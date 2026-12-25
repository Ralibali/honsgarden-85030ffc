// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

// Kör de två migrationerna mot en lokal Postgres med enkla ersättare för pg_cron och
// pg_net, och med jobben som de såg ut i produktion den 23 december 2026.
const MIGRATIONS = ['20261223155500_scheduled_call_codes.sql', '20261223155600_point_scheduled_jobs.sql']
  .map((file) => new URL(`../../supabase/migrations/${file}`, import.meta.url));
const BASE = 'https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1';

const STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema cron;
  create table cron.job (jobid bigserial primary key, jobname text unique, command text not null);
  create function cron.alter_job(
    job_id bigint, schedule text default null, command text default null,
    database text default null, username text default null, active boolean default null
  ) returns void language sql as $$
    update cron.job j set command = coalesce(alter_job.command, j.command) where j.jobid = job_id
  $$;
  create schema net;
  create table net.calls (id bigserial primary key, url text, headers jsonb, body jsonb, timeout_milliseconds integer);
  create function net.http_post(
    url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
    headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000
  ) returns bigint language sql as $$
    insert into net.calls (url, headers, body, timeout_milliseconds) values (url, headers, body, timeout_milliseconds) returning id
  $$;
  create table public.health_events (id int primary key, egg_safe_from date, karens_end_notified boolean not null default false);
  create table public.health_schedules (id int primary key, is_active boolean not null default true, next_due_date date not null, last_reminded_due date);
`;

const withApikey = (fn: string) => `
  select net.http_post(url:='${BASE}/${fn}',
    headers:='{"Content-Type": "application/json", "apikey": "publik"}'::jsonb, body:='{}'::jsonb) as request_id;`;
const withBearer = (fn: string) =>
  ` SELECT net.http_post(url:='${BASE}/${fn}', headers:='{"Content-Type": "application/json", "Authorization": "Bearer publik"}'::jsonb, body:='{}'::jsonb) as request_id; `;

const BROKEN: Record<string, [edgeFunction: string, command: string]> = {
  'error-alert-digest-15min': ['error-alert-digest', withBearer('error-alert-digest')],
  'process-egg-subscriptions': ['process-egg-subscriptions', withApikey('process-egg-subscriptions')],
  'process-egg-subscriptions-daily': ['process-egg-subscriptions', withApikey('process-egg-subscriptions')],
  'day-2-activation-email': ['day-2-activation-email', withApikey('day-2-activation-email')],
  'health-schedule-reminders-daily': ['health-schedule-reminders', withApikey('health-schedule-reminders')],
  'marketplace-expire-listings-daily': ['marketplace-expire-listings', withApikey('marketplace-expire-listings')],
  'daily-admin-digest': ['daily-admin-digest', withBearer('daily-admin-digest')],
  'premium-expiry-notify': ['premium-expiry-notify', withBearer('premium-expiry-notify')],
  'trial-email-sequence': ['trial-email-sequence', withBearer('trial-email-sequence')],
  'send-payment-reminder-daily': ['send-payment-reminder', withBearer('send-payment-reminder')],
  'daily-premium-expiry-check': ['premium-expiry-cron', withBearer('premium-expiry-cron')],
  'daily-subscription-health-check': ['subscription-health-check', withBearer('subscription-health-check')],
  'weekly-report-email-monday': ['weekly-report-email', withBearer('weekly-report-email')],
};
const EGG_REMINDER = `select public.invoke_cron_function('daily-egg-reminder','{}'::jsonb,30000);`;
const WORKING: Record<string, string> = {
  'daily-egg-reminder': EGG_REMINDER,
  'sync-brevo-daily': withBearer('sync-brevo'),
  'weather-alerts-daily': withApikey('weather-alerts'),
  'process-egg-notifications': withApikey('process-egg-notifications'),
  'cleanup-client-error-logs': "DELETE FROM public.client_error_logs WHERE created_at < now() - interval '30 days'",
};
const brokenCommands = Object.fromEntries(Object.entries(BROKEN).map(([name, [, command]]) => [name, command]));

let db: PGlite;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
}, 30000);
afterEach(() => db.close());

async function addJobs(jobs: Record<string, string>) {
  for (const [name, command] of Object.entries(jobs)) {
    await db.query('insert into cron.job (jobname, command) values ($1, $2)', [name, command]);
  }
}
async function migrate() {
  for (const file of MIGRATIONS) await db.exec(await readFile(file, 'utf8'));
}
async function commands() {
  const { rows } = await db.query<{ jobname: string; command: string }>('select jobname, command from cron.job');
  return Object.fromEntries(rows.map((row) => [row.jobname, row.command]));
}
async function runJob(command: string) {
  await db.exec('truncate net.calls');
  await db.exec(command);
  const { rows } = await db.query<{ url: string; ticket: string; timeout: number; headers: Record<string, string> }>(
    "select url, headers, headers->>'x-cron-ticket' as ticket, timeout_milliseconds as timeout from net.calls",
  );
  expect(rows).toHaveLength(1);
  return rows[0];
}
async function claim(ticket: string, edgeFunction: string) {
  const { rows } = await db.query<{ ok: boolean }>('select public.claim_cron_ticket($1, $2) as ok', [ticket, edgeFunction]);
  return rows[0].ok;
}

describe('jobben', () => {
  it('når rätt funktion med en kod som gäller, och inget annat jobb ändras', async () => {
    await addJobs({ ...brokenCommands, ...WORKING });
    await migrate();
    const after = await commands();

    for (const [name, command] of Object.entries(WORKING)) expect(after[name], name).toBe(command);
    for (const [name, [edgeFunction]] of Object.entries({ ...BROKEN, 'daily-egg-reminder': ['daily-egg-reminder', ''] as [string, string] })) {
      const call = await runJob(after[name]);
      expect(call.url, name).toBe(`${BASE}/${edgeFunction}`);
      expect(call.timeout, name).toBeGreaterThanOrEqual(15000);
      expect(Object.keys(call.headers).sort(), name).toEqual(['Content-Type', 'x-cron-ticket']);
      expect(await claim(call.ticket, edgeFunction), name).toBe(true);
    }
  });

  it('ger samma resultat när migrationen körs en gång till', async () => {
    await addJobs({ ...brokenCommands, ...WORKING });
    await migrate();
    const first = await commands();
    await migrate();
    expect(await commands()).toEqual(first);
  });

  it('lämnar ett jobb som anropar något annat än väntat', async () => {
    const other = {
      'daily-admin-digest': withBearer('daily-admin-digest-v2'),
      'error-alert-digest-15min': withBearer('error-alert-digest').replace(BASE, 'https://example.test/functions/v1'),
    };
    await addJobs(other);
    await migrate();
    expect(await commands()).toEqual(other);
  });

  it('går att köra där inga jobb finns', async () => {
    await migrate();
    expect(await commands()).toEqual({});
  });
});

describe('engångskoden', () => {
  beforeEach(migrate);
  const newTicket = async () => (await runJob(EGG_REMINDER)).ticket;

  it('gäller en enda gång', async () => {
    const ticket = await newTicket();
    expect(await claim(ticket, 'daily-egg-reminder')).toBe(true);
    expect(await claim(ticket, 'daily-egg-reminder')).toBe(false);
  });

  it('gäller bara den funktion den skapades för', async () => {
    const ticket = await newTicket();
    expect(await claim(ticket, 'weekly-report-email')).toBe(false);
    expect(await claim(ticket, 'daily-egg-reminder')).toBe(true);
  });

  it('slutar gälla efter tio minuter och städas bort', async () => {
    const ticket = await newTicket();
    await db.exec("update app_private.cron_tickets set created_at = now() - interval '11 minutes'");
    expect(await claim(ticket, 'daily-egg-reminder')).toBe(false);
    await db.exec("update app_private.cron_tickets set created_at = now() - interval '2 hours'");
    await newTicket();
    const { rows } = await db.query('select 1 from app_private.cron_tickets');
    expect(rows).toHaveLength(1);
  });

  it('går inte att gissa sig till', async () => {
    await newTicket();
    expect(await claim('00000000-0000-4000-8000-000000000000', 'daily-egg-reminder')).toBe(false);
  });

  it('vägrar konstiga funktionsnamn', async () => {
    for (const name of ['../auth/v1', 'a b', '', 'A']) {
      await expect(db.query('select public.invoke_cron_function($1)', [name])).rejects.toThrow('Ogiltigt funktionsnamn');
    }
  });

  it.each(['anon', 'authenticated', 'service_role'])('%s kan varken läsa koder eller starta jobb', async (role) => {
    await newTicket();
    await db.exec(`set role ${role}`);
    await expect(db.query('select * from app_private.cron_tickets')).rejects.toThrow('permission denied');
    await expect(db.query("insert into app_private.cron_tickets (edge_function) values ('x')")).rejects.toThrow('permission denied');
    await expect(db.query("select public.invoke_cron_function('daily-egg-reminder')")).rejects.toThrow('permission denied');
    await db.exec('reset role');
  });

  it('kan bara servern lösa in', async () => {
    const ticket = await newTicket();
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await expect(claim(ticket, 'daily-egg-reminder')).rejects.toThrow('permission denied');
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    expect(await claim(ticket, 'daily-egg-reminder')).toBe(true);
    await db.exec('reset role');
  });
});

it('markerar gamla hälsobesked som skickade men lämnar de nya', async () => {
  await db.exec(`
    insert into public.health_events (id, egg_safe_from) values
      (1, current_date - 90), (2, current_date - 1), (3, current_date), (4, current_date + 5), (5, null);
    insert into public.health_schedules (id, is_active, next_due_date) values
      (1, true, current_date - 90), (2, true, current_date - 1), (3, true, current_date + 2), (4, false, current_date - 90);
  `);
  await migrate();
  const events = await db.query('select id from public.health_events where karens_end_notified order by id');
  const schedules = await db.query('select id from public.health_schedules where last_reminded_due = next_due_date order by id');
  expect(events.rows).toEqual([{ id: 1 }]);
  expect(schedules.rows).toEqual([{ id: 1 }]);
});

describe('synken till Brevo', () => {
  const pointSync = async () => db.exec(await readFile(
    new URL('../../supabase/migrations/20261224000500_point_brevo_sync_job.sql', import.meta.url), 'utf8',
  ));

  it('går via engångskoden, och inget annat jobb ändras', async () => {
    await addJobs({ ...brokenCommands, ...WORKING });
    await migrate();
    const before = await commands();
    await pointSync();
    await pointSync();
    const { 'sync-brevo-daily': sync, ...others } = await commands();
    const { 'sync-brevo-daily': _old, ...othersBefore } = before;
    expect(others).toEqual(othersBefore);
    const call = await runJob(sync);
    expect(call.url).toBe(`${BASE}/sync-brevo`);
    expect(call.timeout).toBe(60000);
    expect(await claim(call.ticket, 'sync-brevo')).toBe(true);
  });

  it('lämnar ett jobb som anropar något annat', async () => {
    const other = { 'sync-brevo-daily': withBearer('sync-brevo-v2') };
    await addJobs(other);
    await migrate();
    await pointSync();
    expect(await commands()).toEqual(other);
  });
});

describe('de sex sista jobben', () => {
  const pointLast = async () => db.exec(await readFile(
    new URL('../../supabase/migrations/20261225120000_point_last_jobs.sql', import.meta.url), 'utf8',
  ));
  // Så såg de ut i produktion den 25 december 2026, med påhittade nycklar.
  const withVault = (fn: string) => `
  SELECT net.http_post(url := '${BASE}/${fn}', headers := jsonb_build_object('Content-Type','application/json',
    'Authorization','Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'nyckel')), body := '{}'::jsonb
  );`;
  const withSecret = (fn: string) => `
  SELECT net.http_post(url := '${BASE}/${fn}', headers := jsonb_build_object('Content-Type','application/json',
    'x-cron-secret','hemlig-i-klartext'), body := jsonb_build_object('triggered_at', now())
  );`;
  const LAST: Record<string, [edgeFunction: string, command: string]> = {
    'pickup-reminder-daily': ['pickup-reminder', withVault('pickup-reminder')],
    'send-review-request-daily': ['send-review-request', withVault('send-review-request')],
    'reko-pickup-reminder-daily': ['reko-pickup-reminder', withSecret('reko-pickup-reminder')],
    'process-egg-notifications': ['process-egg-notifications', withSecret('process-egg-notifications')],
    'marketplace-alerts-dispatch': ['marketplace-alerts-dispatch', withSecret('marketplace-alerts-dispatch')],
    'dispatch-egg-alerts-hourly': ['dispatch-egg-alerts', withSecret('dispatch-egg-alerts')],
  };
  const lastCommands = Object.fromEntries(Object.entries(LAST).map(([name, [, command]]) => [name, command]));

  it('når rätt funktion med en kod, och inget annat jobb ändras', async () => {
    const { 'process-egg-notifications': _replaced, ...others } = WORKING;
    await addJobs({ ...brokenCommands, ...others, ...lastCommands });
    await migrate();
    const before = await commands();
    await pointLast();
    const after = await commands();

    for (const name of Object.keys(before)) if (!(name in LAST)) expect(after[name], name).toBe(before[name]);
    for (const [name, [edgeFunction]] of Object.entries(LAST)) {
      expect(after[name], name).not.toMatch(/secret|vault|Bearer/i);
      const call = await runJob(after[name]);
      expect(call.url, name).toBe(`${BASE}/${edgeFunction}`);
      expect(call.timeout, name).toBeGreaterThanOrEqual(30000);
      expect(Object.keys(call.headers).sort(), name).toEqual(['Content-Type', 'x-cron-ticket']);
      expect(await claim(call.ticket, edgeFunction), name).toBe(true);
    }
    await pointLast();
    expect(await commands()).toEqual(after);
  });

  it('lämnar ett jobb som anropar något annat än väntat', async () => {
    const other = {
      'pickup-reminder-daily': withVault('pickup-reminder-v2'),
      'dispatch-egg-alerts-hourly': withSecret('dispatch-egg-alerts').replace(BASE, 'https://example.test/functions/v1'),
    };
    await addJobs(other);
    await migrate();
    await pointLast();
    expect(await commands()).toEqual(other);
  });
});
