// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

// Kör migrationen mot en lokal Postgres med enkla ersättare för pg_cron,
// vault och pg_net. Testet ska visa att ett jobb bara skrivs om när anropet
// bevisligen blir detsamma som förut, och att inget annat rörs.

const MIGRATION = new URL(
  "../../supabase/migrations/20261110111000_cron_secret_from_vault.sql",
  import.meta.url,
);
const REPAIR = new URL(
  "../../supabase/migrations/20261223155500_repair_scheduled_jobs.sql",
  import.meta.url,
);
const BASE = "https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1";

const STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema cron;
  create table cron.job (
    jobid bigserial primary key, schedule text not null, command text not null,
    jobname text unique, active boolean not null default true
  );
  create function cron.alter_job(
    job_id bigint, schedule text default null, command text default null,
    database text default null, username text default null, active boolean default null
  ) returns void language plpgsql as $$
  begin
    update cron.job j set
      schedule = coalesce(alter_job.schedule, j.schedule),
      command = coalesce(alter_job.command, j.command),
      active = coalesce(alter_job.active, j.active)
    where j.jobid = job_id;
  end $$;

  create schema vault;
  create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(new_secret text, new_name text default null, new_description text default '')
  returns uuid language sql as $$
    insert into vault.secrets (name, secret, description) values (new_name, new_secret, new_description) returning id
  $$;

  create schema net;
  create table net.calls (id bigserial primary key, url text, headers jsonb, body jsonb, timeout_milliseconds integer);
  create function net.http_post(
    url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
    headers jsonb default '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds integer default 5000
  ) returns bigint language sql as $$
    insert into net.calls (url, headers, body, timeout_milliseconds)
    values (url, headers, body, timeout_milliseconds) returning id
  $$;
`;

/**
 * Samma skrivsätt som de befintliga jobben använder: jsonb_build_object med
 * hemligheten som en vanlig SQL-sträng, radbrytningar och blanksteg inräknade.
 */
const INLINE_SECRET = "Zx81TestHemlighetSomInteFinnsNagonAnnanstans";
const rekoJob = {
  secret: INLINE_SECRET,
  command: `
  SELECT net.http_post(
    url := '${BASE}/reko-pickup-reminder',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-secret','${INLINE_SECRET}'
    ),
    body := '{}'::jsonb
  );
  `,
};

const jsonStyle = (fn: string, secret: string, extra = "") => `
  select net.http_post(
    url:='${BASE}/${fn}',
    headers:='{"Content-Type":"application/json","X-Cron-Secret": "${secret}"}'::jsonb,
    body:='{}'::jsonb${extra}
  ) as request_id;`;

const VAULT_STYLE = `
  SELECT net.http_post(
    url := '${BASE}/premium-expiry-cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)
    ),
    body := jsonb_build_object('time', now())
  ) AS request_id;`;

const NO_SECRET = `
  SELECT net.http_post(url:='${BASE}/marketplace-expire-listings',
    headers:='{"Content-Type":"application/json","apikey":"public-anon-key"}'::jsonb, body:='{}'::jsonb);`;

const NOT_HTTP = `DELETE FROM public.client_error_logs WHERE created_at < now() - interval '30 days'`;

let db: PGlite | undefined;
// Kall WASM-/databasstart hör till fixturen. Varje test får en egen databas;
// migrationen och dess kontroller behåller testets vanliga tidsgräns.
beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
}, 30000);

afterEach(async () => {
  await db?.close();
  db = undefined;
});

async function setup(options: { vault?: string; jobs: Record<string, string> }) {
  const target = db;
  if (!target) throw new Error("Testdatabasen är inte initierad");
  if (options.vault) {
    await target.query("insert into vault.secrets (name, secret) values ('CRON_SECRET', $1)", [options.vault]);
  }
  for (const [name, command] of Object.entries(options.jobs)) {
    await target.query("insert into cron.job (jobname, schedule, command) values ($1, '0 9 * * *', $2)", [name, command]);
  }
  return target;
}

async function migrate(target: PGlite) {
  await target.exec(await readFile(MIGRATION, "utf8"));
}

async function commands(target: PGlite) {
  const { rows } = await target.query<{ jobname: string; command: string }>(
    "select jobname, command from cron.job order by jobname",
  );
  return Object.fromEntries(rows.map((row) => [row.jobname, row.command]));
}

async function overview(target: PGlite) {
  const { rows } = await target.query<{ jobname: string; auth: string; edge_function: string | null }>(
    "select jobname, auth, edge_function from public.cron_auth_overview()",
  );
  return Object.fromEntries(rows.map((row) => [row.jobname, row.auth]));
}

describe("tomt vault och jobb som är överens om hemligheten", () => {
  it("lägger hemligheten i vault och skriver om jobben utan att anropet ändras", async () => {
    const reko = rekoJob;
    const target = await setup({
      jobs: {
        "reko-pickup-reminder-daily": reko.command,
        "daily-egg-reminder": jsonStyle("daily-egg-reminder", reko.secret, ",\n    timeout_milliseconds := 30000"),
        "daily-premium-expiry-check": VAULT_STYLE,
        "marketplace-expire-listings-daily": NO_SECRET,
        "cleanup-client-error-logs": NOT_HTTP,
      },
    });
    const before = await commands(target);

    await migrate(target);
    const after = await commands(target);

    expect(after["reko-pickup-reminder-daily"]).toBe("SELECT public.invoke_cron_function('reko-pickup-reminder');");
    expect(after["daily-egg-reminder"]).toBe(
      "SELECT public.invoke_cron_function('daily-egg-reminder', '{}'::jsonb, 30000);",
    );
    // Jobb som redan läser vault, saknar hemlighet eller inte är HTTP rörs inte.
    for (const name of ["daily-premium-expiry-check", "marketplace-expire-listings-daily", "cleanup-client-error-logs"]) {
      expect(after[name], name).toBe(before[name]);
    }
    // Ingen hemlighet står kvar i något jobb.
    expect(Object.values(after).join("\n")).not.toContain(reko.secret);
    expect(await overview(target)).toEqual({
      "cleanup-client-error-logs": "anropar ingen funktion",
      "daily-egg-reminder": "vault (hjälpfunktion)",
      "daily-premium-expiry-check": "vault",
      "marketplace-expire-listings-daily": "annan (ingen cron-hemlighet)",
      "reko-pickup-reminder-daily": "vault (hjälpfunktion)",
    });

    // De omskrivna jobben skickar samma hemlighet till samma adress som förut.
    await target.exec(after["reko-pickup-reminder-daily"]);
    await target.exec(after["daily-egg-reminder"]);
    // ... och jobbet som redan läste vault fungerar nu, när hemligheten finns där.
    await target.exec(after["daily-premium-expiry-check"]);
    const { rows } = await target.query<{ url: string; secret: string; timeout_milliseconds: number }>(
      "select url, headers->>'x-cron-secret' as secret, timeout_milliseconds from net.calls order by id",
    );
    expect(rows).toEqual([
      { url: `${BASE}/reko-pickup-reminder`, secret: reko.secret, timeout_milliseconds: 5000 },
      { url: `${BASE}/daily-egg-reminder`, secret: reko.secret, timeout_milliseconds: 30000 },
      { url: `${BASE}/premium-expiry-cron`, secret: reko.secret, timeout_milliseconds: 5000 },
    ]);
  });

  it("följer med när hemligheten sedan byts i vault", async () => {
    const reko = rekoJob;
    const target = await setup({ jobs: { "reko-pickup-reminder-daily": reko.command } });
    await migrate(target);

    await target.exec("update vault.secrets set secret = 'ny-hemlighet' where name = 'CRON_SECRET'");
    await target.exec((await commands(target))["reko-pickup-reminder-daily"]);

    const { rows } = await target.query<{ secret: string }>("select headers->>'x-cron-secret' as secret from net.calls");
    expect(rows).toEqual([{ secret: "ny-hemlighet" }]);
  });

  it("ger samma resultat om migrationen körs en gång till", async () => {
    const reko = rekoJob;
    const target = await setup({ jobs: { "reko-pickup-reminder-daily": reko.command } });
    await migrate(target);
    const first = await commands(target);
    await migrate(target);
    expect(await commands(target)).toEqual(first);
    const { rows } = await target.query("select 1 from vault.secrets where name = 'CRON_SECRET'");
    expect(rows).toHaveLength(1);
  });
});

describe("lägen där ett jobb inte får röras", () => {
  it("lämnar jobb orörda när vault har en annan hemlighet än jobbet", async () => {
    const target = await setup({
      vault: "nagot-annat",
      jobs: { "daily-egg-reminder": jsonStyle("daily-egg-reminder", "jobbets-hemlighet") },
    });
    const before = await commands(target);
    await migrate(target);
    expect(await commands(target)).toEqual(before);
    expect(await overview(target)).toEqual({ "daily-egg-reminder": "KLARTEXT" });
    const { rows } = await target.query<{ secret: string }>("select secret from vault.secrets");
    expect(rows).toEqual([{ secret: "nagot-annat" }]);
  });

  it("gissar inte när jobben har olika hemligheter och vault är tomt", async () => {
    const target = await setup({
      jobs: {
        "daily-egg-reminder": jsonStyle("daily-egg-reminder", "hemlighet-a"),
        "weekly-report-email": jsonStyle("weekly-report-email", "hemlighet-b"),
      },
    });
    const before = await commands(target);
    await migrate(target);
    expect(await commands(target)).toEqual(before);
    const { rows } = await target.query("select 1 from vault.secrets");
    expect(rows).toHaveLength(0);
  });

  it("skriver bara om enkla anrop till projektets egna funktioner", async () => {
    const secret = "samma-hemlighet";
    const target = await setup({
      vault: secret,
      jobs: {
        "matchar": jsonStyle("weekly-report-email", secret),
        "annan-vard": jsonStyle("x", secret).replace(BASE, "https://example.test/functions/v1"),
        "tva-anrop": jsonStyle("daily-egg-reminder", secret) + jsonStyle("weekly-report-email", secret),
        "laser-body": jsonStyle("send-payment-reminder", secret),
      },
    });
    const before = await commands(target);
    await migrate(target);
    const after = await commands(target);

    expect(after["matchar"]).toBe("SELECT public.invoke_cron_function('weekly-report-email');");
    for (const name of ["annan-vard", "tva-anrop", "laser-body"]) {
      expect(after[name], name).toBe(before[name]);
    }
  });
});

describe("invoke_cron_function", () => {
  it("vägrar anropa utan hemlighet i vault eller med ett konstigt funktionsnamn", async () => {
    const target = await setup({ jobs: {} });
    await migrate(target);
    await expect(target.query("select public.invoke_cron_function('daily-egg-reminder')")).rejects
      .toThrow(/CRON_SECRET saknas/);

    await target.exec("insert into vault.secrets (name, secret) values ('CRON_SECRET', 's')");
    for (const name of ["../admin", "https://example.test/x", "A", "", "a b", "a/b?c=d"]) {
      await expect(target.query("select public.invoke_cron_function($1)", [name]), name).rejects
        .toThrow(/Ogiltigt funktionsnamn/);
    }
    await expect(target.query("select public.invoke_cron_function(null)")).rejects.toThrow(/Ogiltigt funktionsnamn/);
    const { rows } = await target.query("select 1 from net.calls");
    expect(rows).toHaveLength(0);
  });

  it.each(["anon", "authenticated", "service_role"])("går inte att nå för %s", async (role) => {
    const target = await setup({ vault: "s", jobs: {} });
    await migrate(target);
    await target.exec(`grant usage on schema public to ${role}; set role ${role};`);
    await expect(target.query("select public.invoke_cron_function('daily-egg-reminder')")).rejects
      .toThrow(/permission denied/);
    await expect(target.query("select * from public.cron_auth_overview()")).rejects.toThrow(/permission denied/);
  });
});

describe("jobben som fick nej", () => {
  const PUBLIC_KEY = "publik-nyckel";
  const SERVER_KEY = "server-nyckel";
  // Så såg jobben ut i produktion: publik nyckel som apikey, eller som Bearer.
  const withApikey = (fn: string) => `
  select net.http_post(
    url:='${BASE}/${fn}',
    headers:='{"Content-Type": "application/json", "apikey": "${PUBLIC_KEY}"}'::jsonb,
    body:=concat('{"time": "', now(), '"}')::jsonb
  ) as request_id;
  `;
  const withBearer = (fn: string) =>
    ` SELECT net.http_post(url:='${BASE}/${fn}', headers:='{"Content-Type": "application/json", "Authorization": "Bearer ${PUBLIC_KEY}"}'::jsonb, body:='{}'::jsonb) as request_id; `;
  const paymentReminder = `
  SELECT net.http_post(
    url := '${BASE}/send-payment-reminder',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1)
    ),
    body := '{"mode":"cron"}'::jsonb
  ) AS request_id;
  `;
  const brokenJobs: Record<string, string> = {
    "error-alert-digest-15min": withBearer("error-alert-digest"),
    "process-egg-subscriptions": withApikey("process-egg-subscriptions"),
    "process-egg-subscriptions-daily": withApikey("process-egg-subscriptions"),
    "day-2-activation-email": withApikey("day-2-activation-email"),
    "health-schedule-reminders-daily": withApikey("health-schedule-reminders"),
    "marketplace-expire-listings-daily": withApikey("marketplace-expire-listings"),
    "daily-admin-digest": withBearer("daily-admin-digest"),
    "premium-expiry-notify": withBearer("premium-expiry-notify"),
    "weekly-report-email-monday": withBearer("weekly-report-email"),
    "daily-premium-expiry-check": VAULT_STYLE,
    "daily-subscription-health-check": VAULT_STYLE.replace("premium-expiry-cron", "subscription-health-check"),
    "trial-email-sequence": VAULT_STYLE.replace("premium-expiry-cron", "trial-email-sequence"),
  };
  // Jobb som fungerar på annat sätt och inte får röras.
  const otherJobs: Record<string, string> = {
    "sync-brevo-daily": withBearer("sync-brevo"),
    "weather-alerts-daily": withApikey("weather-alerts"),
    "cleanup-client-error-logs": NOT_HTTP,
  };
  const HEALTH = `
    create table public.health_events (id int primary key, egg_safe_from date, karens_end_notified boolean not null default false);
    create table public.health_schedules (id int primary key, is_active boolean not null default true, next_due_date date not null, last_reminded_due date);
  `;

  async function prepare(jobs: Record<string, string>) {
    const target = await setup({ jobs });
    await target.exec(HEALTH);
    await target.query("insert into vault.secrets (name, secret) values ('email_queue_service_role_key', $1)", [SERVER_KEY]);
    return target;
  }
  const repair = async (target: PGlite) => target.exec(await readFile(REPAIR, "utf8"));

  it("skickar rätt hemlighet till rätt funktion och rör inget annat", async () => {
    const target = await prepare({
      "reko-pickup-reminder-daily": rekoJob.command,
      "send-payment-reminder-daily": paymentReminder,
      ...brokenJobs,
      ...otherJobs,
    });
    await migrate(target);
    await repair(target);
    const after = await commands(target);

    for (const [name, command] of Object.entries(otherJobs)) expect(after[name], name).toBe(command);

    const called: Record<string, { url: string; secret: string; timeout: number }> = {};
    for (const name of ["reko-pickup-reminder-daily", "send-payment-reminder-daily", ...Object.keys(brokenJobs)]) {
      await target.exec("truncate net.calls");
      await target.exec(after[name]);
      const { rows } = await target.query<{ url: string; secret: string; timeout: number }>(
        "select url, headers->>'x-cron-secret' as secret, timeout_milliseconds as timeout from net.calls",
      );
      expect(rows, name).toHaveLength(1);
      called[name] = rows[0];
      expect(rows[0].secret, name).toBe(INLINE_SECRET);
      // pg_net ger upp efter fem sekunder om inget annat står i jobbet.
      expect(rows[0].timeout, name).toBeGreaterThanOrEqual(15000);
    }
    expect(Object.fromEntries(Object.entries(called).map(([name, call]) => [name, call.url.replace(`${BASE}/`, "")]))).toEqual({
      "reko-pickup-reminder-daily": "reko-pickup-reminder",
      "send-payment-reminder-daily": "send-payment-reminder",
      "error-alert-digest-15min": "error-alert-digest",
      "process-egg-subscriptions": "process-egg-subscriptions",
      "process-egg-subscriptions-daily": "process-egg-subscriptions",
      "day-2-activation-email": "day-2-activation-email",
      "health-schedule-reminders-daily": "health-schedule-reminders",
      "marketplace-expire-listings-daily": "marketplace-expire-listings",
      "daily-admin-digest": "daily-admin-digest",
      "premium-expiry-notify": "premium-expiry-notify",
      "weekly-report-email-monday": "weekly-report-email",
      "daily-premium-expiry-check": "premium-expiry-cron",
      "daily-subscription-health-check": "subscription-health-check",
      "trial-email-sequence": "trial-email-sequence",
    });
    // Varken hemligheten eller servernyckeln får stå i klartext i ett jobb.
    expect(Object.values(after).join("\n")).not.toContain(INLINE_SECRET);
    expect(Object.values(after).join("\n")).not.toContain(SERVER_KEY);
  });

  it("ger betalningspåminnelsen en JWT, för den funktionen har verify_jwt = true", async () => {
    const target = await prepare({ "reko-pickup-reminder-daily": rekoJob.command, "send-payment-reminder-daily": paymentReminder });
    await migrate(target);
    await repair(target);
    await target.exec((await commands(target))["send-payment-reminder-daily"]);
    const { rows } = await target.query("select headers, body from net.calls");
    expect(rows).toEqual([{
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVER_KEY}`, "x-cron-secret": INLINE_SECRET },
      body: { mode: "cron" },
    }]);
  });

  it("ändrar inga jobb när hemligheten saknas i vault", async () => {
    const target = await prepare(brokenJobs);
    await migrate(target);
    await repair(target);
    expect(await commands(target)).toEqual(brokenJobs);
  });

  it("lämnar ett jobb som anropar något annat än väntat", async () => {
    const target = await prepare({
      "reko-pickup-reminder-daily": rekoJob.command,
      "daily-admin-digest": withBearer("daily-admin-digest-v2"),
      "error-alert-digest-15min": withBearer("error-alert-digest").replace(BASE, "https://example.test/functions/v1"),
    });
    const before = await commands(target);
    await migrate(target);
    await repair(target);
    const after = await commands(target);
    expect(after["daily-admin-digest"]).toBe(before["daily-admin-digest"]);
    expect(after["error-alert-digest-15min"]).toBe(before["error-alert-digest-15min"]);
  });

  it("markerar gamla hälsobesked som skickade men lämnar de nya", async () => {
    const target = await prepare({});
    await target.exec(`
      insert into public.health_events (id, egg_safe_from) values
        (1, current_date - 90), (2, current_date - 1), (3, current_date), (4, current_date + 5), (5, null);
      insert into public.health_schedules (id, is_active, next_due_date) values
        (1, true, current_date - 90), (2, true, current_date - 1), (3, true, current_date + 2), (4, false, current_date - 90);
    `);
    await repair(target);
    const events = await target.query("select id from public.health_events where karens_end_notified order by id");
    const schedules = await target.query("select id from public.health_schedules where last_reminded_due = next_due_date order by id");
    expect(events.rows).toEqual([{ id: 1 }]);
    expect(schedules.rows).toEqual([{ id: 1 }]);
  });

  it("ger samma resultat en gång till", async () => {
    const target = await prepare({ "reko-pickup-reminder-daily": rekoJob.command, "send-payment-reminder-daily": paymentReminder, ...brokenJobs });
    await migrate(target);
    await repair(target);
    const first = await commands(target);
    await repair(target);
    expect(await commands(target)).toEqual(first);
  });
});
