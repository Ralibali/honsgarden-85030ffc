// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CRON_SECRET, loadFunction, SERVICE_KEY } from './edgeFunctionHarness';

// De schemalagda funktionerna har verify_jwt = false och är alltså öppna mot
// nätet. De ska köra för pg_cron och servern, och för ingen annan.
const FUNCTIONS = [
  'daily-admin-digest', 'daily-egg-reminder', 'day-2-activation-email', 'error-alert-digest',
  'health-schedule-reminders', 'marketplace-expire-listings', 'premium-expiry-notify',
  'process-egg-subscriptions', 'reko-pickup-reminder', 'trial-email-sequence', 'weekly-report-email',
];

async function status(name: string, headers: Record<string, string>) {
  const { handler } = loadFunction(name, {}, { claim_due_egg_subscriptions: [], due_egg_reminders: [] });
  const response = await handler(new Request('https://test.invalid', { method: 'POST', headers, body: '{}' }));
  return response.status;
}

describe.each(FUNCTIONS)('%s', (name) => {
  it('kör för pg_cron och servern', async () => {
    expect(await status(name, { 'x-cron-secret': CRON_SECRET })).toBe(200);
    expect(await status(name, { Authorization: `Bearer ${SERVICE_KEY}` })).toBe(200);
  });

  it('nekar alla andra', async () => {
    expect(await status(name, {})).toBe(401);
    expect(await status(name, { apikey: 'anon', Authorization: 'Bearer anon' })).toBe(401);
    expect(await status(name, { 'x-cron-secret': 'fel' })).toBe(401);
    expect(await status(name, { 'x-cron-secret': '' })).toBe(401);
  });
});
