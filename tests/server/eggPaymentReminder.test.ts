// @vitest-environment node
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canChangeEggPickup, isEggPaymentDue, isUnpaidEggPickup } from '@/lib/eggOrderStatus';
import * as html from '../../supabase/functions/_shared/html';

const compiled = ts.transpileModule(readFileSync('supabase/functions/send-payment-reminder/index.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

type Row = Record<string, unknown>;
function setup(paymentStates: string[], refundAfterSelection = false) {
  const rows: Row[] = paymentStates.map((payment, index) => ({
    id: `booking-${index}`, listing_id: 'listing', seller_user_id: 'seller',
    customer_name: 'Testkund', customer_email: 'buyer@example.test', packs: 1,
    total_price_sek: 60, status: 'picked_up', payment_status: payment,
    picked_up_at: '2026-12-01T10:00:00Z', cancelled_at: null,
    payment_reminder_last_sent_at: null, payment_reminder_count: 0,
  }));
  let handler!: (request: Request) => Promise<Response>;
  const enqueue = vi.fn(async () => ({ error: null }));
  class Query {
    filters: Array<(row: Row) => boolean> = [];
    patch?: Row;
    constructor(readonly table: string) {}
    select() { return this; }
    eq(key: string, value: unknown) { this.filters.push(row => row[key] === value); return this; }
    neq(key: string, value: unknown) { this.filters.push(row => row[key] !== value); return this; }
    is(key: string, value: unknown) { return this.eq(key, value); }
    not(key: string, operator: string, value: unknown) {
      if (operator !== 'is') throw new Error(`Unexpected operator ${operator}`);
      return this.neq(key, value);
    }
    lte(key: string, value: string) { this.filters.push(row => String(row[key]) <= value); return this; }
    lt(key: string, value: number) { this.filters.push(row => Number(row[key]) < value); return this; }
    update(patch: Row) { this.patch = patch; return this; }
    matches() { return rows.filter(row => this.filters.every(filter => filter(row))); }
    async maybeSingle() {
      if (this.table === 'public_egg_sale_listings') return { data: { title: 'Testgården', price_per_pack: 60 }, error: null };
      if (this.table === 'egg_sale_booking_tokens') return { data: { token: 'test-token' }, error: null };
      return { data: this.matches()[0] ? { ...this.matches()[0] } : null, error: null };
    }
    then(resolve: (result: { data: Row[]; error: null }) => unknown) {
      const selected = this.matches();
      if (this.patch) selected.forEach(row => Object.assign(row, this.patch));
      const data = selected.map(row => ({ ...row }));
      if (!this.patch && refundAfterSelection) rows[0].payment_status = 'refunded';
      return Promise.resolve({ data, error: null }).then(resolve);
    }
  }
  const client = {
    from: (table: string) => new Query(table),
    rpc: enqueue,
    auth: { getUser: async () => ({ data: { user: { id: 'seller' } } }) },
  };
  vm.runInNewContext(compiled, {
    exports: {}, Response, Date, console, crypto,
    require: (name: string) => {
      if (name.endsWith('_shared/html.ts')) return html;
      if (name.endsWith('_shared/scheduledCall.ts')) {
        return { scheduledCallAllowed: async (req: Request) => req.headers.get('Authorization') === 'Bearer test-key' };
      }
      return { createClient: () => client };
    },
    Deno: {
      env: { get: (name: string) => ({ SUPABASE_URL: 'https://test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test-key', SUPABASE_ANON_KEY: 'test-anon' })[name] },
      serve: (value: typeof handler) => { handler = value; },
    },
  });
  return { handler, enqueue };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-05T12:00:00Z')); });
afterEach(() => vi.useRealTimers());

describe('payment reminders', () => {
  it('selects only unpaid orders in the cron query', async () => {
    const { handler, enqueue } = setup(['unpaid', 'paid', 'refunded']);
    const response = await handler(new Request('https://test.invalid', { headers: { Authorization: 'Bearer test-key' } }));
    expect(await response.json()).toEqual({ found: 1, sent: 1, errors: 0 });
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith('enqueue_email', expect.objectContaining({
      payload: expect.objectContaining({ message_id: 'payment-reminder-booking-0-1' }),
    }));
  });

  it('rejects a manual reminder for a refunded pickup before any email is enqueued', async () => {
    const { handler, enqueue } = setup(['refunded']);
    const response = await handler(new Request('https://test.invalid', {
      method: 'POST', headers: { Authorization: 'Bearer seller-session', 'Content-Type': 'application/json' },
      body: JSON.stringify({ booking_id: 'booking-0' }),
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, reason: 'payment_not_due' });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('rechecks payment when an order is refunded after cron candidate selection', async () => {
    const { handler, enqueue } = setup(['unpaid'], true);
    const response = await handler(new Request('https://test.invalid', { headers: { Authorization: 'Bearer test-key' } }));
    expect(await response.json()).toEqual({ found: 1, sent: 0, errors: 0 });
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('seller and customer payment state', () => {
  it.each(['paid', 'refunded'])('keeps %s receipts out of payment actions and outstanding totals', payment_status => {
    const order = { status: 'picked_up', picked_up_at: '2026-12-01', payment_status };
    expect(isEggPaymentDue(order)).toBe(false);
    expect(isUnpaidEggPickup(order)).toBe(false);
  });
  it('still lets a customer pay after collecting an unpaid order', () => {
    const order = { status: 'picked_up', picked_up_at: '2026-12-01', payment_status: 'unpaid' };
    expect(isEggPaymentDue(order)).toBe(true);
    expect(isUnpaidEggPickup(order)).toBe(true);
    expect(canChangeEggPickup(order)).toBe(false);
  });
  it.each(['cancelled', 'no_show', 'refunded'])('does not reopen a terminal %s order in the portal', status => {
    expect(canChangeEggPickup({ status })).toBe(false);
    expect(isEggPaymentDue({ status, payment_status: 'unpaid' })).toBe(false);
  });
});
