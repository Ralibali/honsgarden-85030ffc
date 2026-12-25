// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CRON_SECRET, loadFunction, SERVICE_KEY } from './edgeFunctionHarness';

// De schemalagda funktionerna har verify_jwt = false och är alltså öppna mot
// nätet. De ska köra för databasens jobb och för servern, och för ingen annan.
const SCHEDULED = [
  'daily-admin-digest', 'daily-egg-reminder', 'day-2-activation-email', 'dispatch-egg-alerts', 'error-alert-digest',
  'health-schedule-reminders', 'marketplace-alerts-dispatch', 'marketplace-expire-listings', 'pickup-reminder',
  'premium-expiry-cron', 'premium-expiry-notify', 'process-egg-notifications', 'process-egg-subscriptions',
  'reko-pickup-reminder', 'send-payment-reminder', 'send-review-request', 'subscription-health-check', 'sync-brevo',
  'trial-email-sequence', 'weekly-report-email',
];
const TICKET = '3f0c9a52-7d1e-4b8a-9c55-0a1b2c3d4e5f';

async function call(name: string, headers: Record<string, string>, ticketIsValid = false) {
  const { handler, rpc } = loadFunction(name, {}, {
    claim_cron_ticket: ticketIsValid, claim_due_egg_subscriptions: [], claim_egg_notifications: [], due_egg_reminders: [],
  });
  const response = await handler(new Request('https://test.invalid', { method: 'POST', headers, body: '{}' }));
  const claims = rpc.mock.calls.filter(([fn]) => fn === 'claim_cron_ticket').map(([, args]) => args);
  return { status: response.status, claims };
}

describe.each(SCHEDULED)('%s', (name) => {
  it('kör för servern och för jobb med nyckeln', async () => {
    expect((await call(name, { Authorization: `Bearer ${SERVICE_KEY}` })).status).toBe(200);
    expect((await call(name, { 'x-cron-secret': CRON_SECRET })).status).toBe(200);
  });

  it('nekar alla andra', async () => {
    for (const headers of [
      {}, { apikey: 'anon', Authorization: 'Bearer anon' }, { 'x-cron-secret': 'fel' }, { 'x-cron-secret': '' },
      { 'x-cron': 'true' }, { 'x-cron': 'true', Authorization: 'Bearer eyJ.anon.x' },
    ] as Record<string, string>[]) {
      expect((await call(name, headers)).status, JSON.stringify(headers)).toBe(401);
    }
  });
});

describe.each(SCHEDULED)('%s med engångskod', (name) => {
  it('kör när databasen löser in koden för just den funktionen', async () => {
    const { status, claims } = await call(name, { 'x-cron-ticket': TICKET }, true);
    expect(status).toBe(200);
    expect(claims).toEqual([{ _ticket: TICKET, _function: name }]);
  });

  it('nekar en kod som är använd, gammal eller påhittad', async () => {
    expect((await call(name, { 'x-cron-ticket': TICKET }, false)).status).toBe(401);
  });

  it('frågar inte databasen om något som inte är en kod', async () => {
    for (const ticket of ['', 'x', `${TICKET}'`, TICKET.toUpperCase()]) {
      const { status, claims } = await call(name, { 'x-cron-ticket': ticket }, true);
      expect(status).toBe(401);
      expect(claims).toEqual([]);
    }
  });
});

describe('synken till Brevo från admin', () => {
  const press = async (isAdmin: boolean) => {
    const { handler, fetch } = loadFunction('sync-brevo', {}, { has_role: isAdmin, claim_cron_ticket: false }, { claims: { sub: 'u1' } });
    const response = await handler(new Request('https://test.invalid', { method: 'POST', headers: { Authorization: 'Bearer eyJ.medlem.x' } }));
    return { status: response.status, brevoCalls: fetch.mock.calls.length };
  };

  it('kör för en administratör', async () => {
    expect((await press(true)).status).toBe(200);
  });

  it('nekar en vanlig medlem', async () => {
    expect(await press(false)).toEqual({ status: 403, brevoCalls: 0 });
  });
});
