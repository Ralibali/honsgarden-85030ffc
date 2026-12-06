import { describe, expect, it } from 'vitest';
import { listPlusSubscriptions, verifiedCustomers } from '../../../supabase/functions/_shared/billingIdentity';
import { stripeEntitlement } from '../../../supabase/functions/_shared/premiumExpiry';

const now = new Date('2026-11-10T12:00:00Z');
const user = { id: 'fixture-owner', email: 'fixture@example.invalid' };
const price = 'price_plus';
const end = '2026-12-15T00:00:00.000Z';
const customer = (id: string, owner = '') => ({ id, metadata: { supabase_user_id: owner } });
const sub = (status: string, limit = end, product = price, owner = user.id) => ({
  status, metadata: { supabase_user_id: owner },
  items: { data: [{ price: { id: product }, current_period_end: Date.parse(limit) / 1000 }] },
});
function fixture(customers: ReturnType<typeof customer>[], rows: Record<string, ReturnType<typeof sub>[]>) {
  return {
    customers: {
      retrieve: async (id: string) => customers.find(c => c.id === id) ?? { deleted: true },
      list: () => customers,
    },
    subscriptions: { list: ({ customer }: { customer: string }) => rows[customer] ?? [] },
  } as unknown as Parameters<typeof verifiedCustomers>[0];
}
describe('betalidentitet och utgången Plus', () => {
  it('bevarar verifierad betalning efter e-postbyte', async () => {
    const stripe = fixture([customer('saved', user.id)], { saved: [sub('active')] });
    const identity = await verifiedCustomers(stripe, { ...user, email: null }, 'saved', [price]);
    expect(identity).toEqual({ ids: ['saved'], needsReview: false });
    expect(stripeEntitlement(await listPlusSubscriptions(stripe, identity.ids, [price]), now)).toEqual({ entitled: true, periodEnd: end });
  });
  it('binder ett äldre sparat konto genom abonnemangets ägar-ID och produkt', async () => {
    const stripe = fixture([customer('legacy')], { legacy: [sub('active')] });
    expect(await verifiedCustomers(stripe, user, 'legacy', [price])).toEqual({ ids: ['legacy'], needsReview: false });
  });
  it('kräver avstämning om en adressmatch saknar ägare eller den sparade ägaren avviker', async () => {
    expect(await verifiedCustomers(fixture([customer('legacy')], {}), user, null, [price])).toEqual({ ids: [], needsReview: true });
    expect(await verifiedCustomers(fixture([customer('moved','other')], {}), user, 'moved', [price])).toEqual({ ids: [], needsReview: true });
  });
  it('hanterar borttaget kund-ID och väljer bevisad ny kund', async () => {
    expect(await verifiedCustomers(fixture([customer('new',user.id)], {}), user, 'old', [price])).toEqual({ ids: ['new'], needsReview: false });
  });
  it('kräver Plus-pris för löpande, prov- och förfallen betalning', async () => {
    const stripe = fixture([], { saved: [sub('active',end,'other'), sub('trialing'),sub('past_due'),sub('active')] });
    const valid = await listPlusSubscriptions(stripe, ['saved','saved'], [price]);
    expect(valid).toHaveLength(3);
    for (const row of valid) expect(stripeEntitlement([row], now)).toEqual({ entitled: true, periodEnd: end });
    expect(await listPlusSubscriptions(stripe,['saved'],['unknown'])).toEqual([]);
  });
  it('avslutade, obetalda och utgångna abonnemang ger ingen förlängning', () => {
    expect(stripeEntitlement([sub('canceled'),sub('unpaid'),sub('incomplete'),sub('past_due','2026-11-01')],now)).toEqual({ entitled:false, periodEnd:null });
  });
  it('bevarar längsta förfallodatum och kräver ingen leverantörsfråga utan konto', async () => {
    expect(stripeEntitlement([sub('active','2026-11-20'),sub('active',end)],now).periodEnd).toBe(end);
    expect(await verifiedCustomers(fixture([], {}), { ...user,email:null },null,[price])).toEqual({ids:[],needsReview:false});
  });
  it('låter ett tillfälligt leverantörsfel avbryta nedgradering', async () => {
    const stripe=fixture([],{}); stripe.customers.retrieve = (()=>{throw Error('rate limited');}) as typeof stripe.customers.retrieve;
    await expect(verifiedCustomers(stripe,user,'saved',[price])).rejects.toThrow('rate limited');
  });
});
