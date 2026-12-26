// Loads a Supabase edge function from supabase/functions and runs it
// unchanged: TypeScript is stripped, and Deno, the Supabase client and fetch
// are replaced with recorders. Queries return the fixture rows for their table.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { vi } from 'vitest';

export const HOSTILE = '<img src=x onerror=alert(1)>"&\'';
export const ESCAPED = '&lt;img src=x onerror=alert(1)&gt;&quot;&amp;&#39;';
const FUNCTIONS = path.resolve('supabase/functions');
export const SERVICE_KEY = 'test-service-key';
export const CRON_SECRET = 'test-cron-secret';

export type Row = Record<string, unknown>;
export type Fixtures = Record<string, Row[]>;
export type Email = { to?: unknown; html: string; via: string };

/** A row where every field the test does not set holds hostile text. */
export function hostileRow(fields: Row = {}): Row {
  return new Proxy({ ...fields }, {
    get(target, key) {
      if (typeof key !== 'string' || key in target) return target[key as string];
      if (key === 'toJSON' || key === 'then') return undefined;
      return HOSTILE;
    },
  });
}

export function loadFunction(name: string, fixtures: Fixtures, rpcResults: Record<string, unknown> = {}, account: Row = {}) {
  const emails: Email[] = [];
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  class Query {
    isSingle = false;
    constructor(readonly table: string) {}
    result() {
      const rows = fixtures[this.table] ?? [];
      return this.isSingle ? { data: rows[0] ?? null, error: null } : { data: rows, error: null, count: rows.length };
    }
    maybeSingle() { this.isSingle = true; return Promise.resolve(this.result()); }
    then(resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) {
      return Promise.resolve(this.result()).then(resolve, reject);
    }
  }
  const chain = (table: string) => new Proxy(new Query(table), {
    get(target, key, receiver) {
      if (key in target) {
        const value = Reflect.get(target, key, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      }
      if (key === 'single') return () => { target.isSingle = true; return Promise.resolve(target.result()); };
      return (...args: unknown[]) => { calls.push({ table, method: String(key), args }); return receiver; };
    },
  });
  const client = {
    from: (table: string) => chain(table),
    rpc: vi.fn(async (fn: string, args: { payload?: { html?: string; to?: string; recipient_email?: string } }) => {
      if (fn === 'enqueue_email' && args?.payload?.html) {
        emails.push({ to: args.payload.to ?? args.payload.recipient_email, html: args.payload.html, via: 'enqueue_email' });
      }
      return { data: rpcResults[fn] ?? true, error: null };
    }),
    auth: { getUser: async () => ({ data: { user: null }, error: null }), getClaims: async () => ({ data: account.claims ? { claims: account.claims } : null, error: null }),
      admin: { getUserById: async () => ({ data: { user: { email: 'user@example.test', ...account } }, error: null }) } },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: 'https://test.invalid/x.jpg' } }) }) },
  };
  const fetch = vi.fn(async (url: string, init?: { body?: string }) => {
    if (String(url).includes('api.brevo.com') && init?.body) {
      const body = JSON.parse(init.body) as { to?: unknown; htmlContent: string };
      emails.push({ to: body.to, html: body.htmlContent, via: 'brevo' });
    }
    if (String(url).includes('nominatim.openstreetmap.org')) {
      return new Response(JSON.stringify([{ lat: '59.33', lon: '18.06' }]), { status: 200 });
    }
    return new Response(JSON.stringify({ messageId: 'm1' }), { status: 200 });
  });

  let handler!: (request: Request) => Promise<Response>;
  const modules = new Map<string, unknown>();
  const env: Record<string, string> = {
    SUPABASE_URL: 'https://test.invalid', SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: 'anon',
    CRON_SECRET, BREVO_API_KEY: 'brevo-test', STRIPE_SECRET_KEY: 'stripe-test', SITE_URL: 'https://honsgarden.test', PUBLIC_SITE_URL: 'https://honsgarden.test',
  };
  const context = {
    Response, Request, Headers, URL, URLSearchParams, Date, console, crypto, TextEncoder, TextDecoder, fetch,
    setTimeout, clearTimeout, AbortController, AbortSignal, Intl, Math, JSON, Promise,
    Deno: { env: { get: (key: string) => env[key] }, serve: (fn: typeof handler) => { handler = fn; } },
  } as Record<string, unknown>;
  const run = (file: string) => {
    const exports: Record<string, unknown> = {};
    const source = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(source, { ...context, exports, module: { exports }, require: (spec: string) => load(spec, file) });
    return exports;
  };
  const load = (spec: string, from: string) => {
    if (spec.includes('supabase-js') && spec.endsWith('/cors')) return { corsHeaders: {} };
    if (spec.includes('supabase-js')) return { createClient: () => client };
    if (spec.includes('/stripe@')) return { default: class Stripe {} };
    if (spec.includes('deno.land/std')) return { serve: (fn: typeof handler) => { handler = fn; } };
    if (spec.startsWith('.')) {
      const file = path.resolve(path.dirname(from), spec);
      if (!modules.has(file)) modules.set(file, run(file));
      return modules.get(file);
    }
    throw new Error(`Unexpected import ${spec}`);
  };
  run(path.join(FUNCTIONS, name, 'index.ts'));
  return { handler, emails, calls, fetch, rpc: client.rpc };
}
