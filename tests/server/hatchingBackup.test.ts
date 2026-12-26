// @vitest-environment node
import { readFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

const base = 'https://farm.example.invalid';
const owner = 'owner';
const source = ts.transpileModule(readFileSync('supabase/functions/generate-backup/index.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
type Row = Record<string, string | number | null>;

// Keep the deployed Deno handler intact. Stand in for the remote JSZip module
// with a local ZIP writer and inspect the actual bytes passed to Storage.
class Archive {
  constructor(private prefix = '', private entries: Record<string, Uint8Array> = {}) {}
  folder(path: string) { return new Archive(this.prefix + path + '/', this.entries); }
  file(path: string, value: string | Uint8Array) {
    const name = this.prefix + path;
    if (name in this.entries) throw new Error('Duplicate archive entry');
    this.entries[name] = typeof value === 'string' ? strToU8(value) : value;
  }
  async generateAsync() { return zipSync(this.entries); }
}

function setup() {
  const tables: Record<string, Row[]> = {
    flocks: [{ user_id: owner, id: 'flock' }],
    hens: [
      { user_id: owner, id: 'h1', image_url: base + '/storage/v1/object/sign/hen-images/owner/h1.webp?token=private&v=1' },
      { user_id: owner, id: 'h2', image_url: base + '/storage/v1/object/public/hen-images/other/h2.jpg' },
      { user_id: 'other', id: 'h3', image_url: null },
    ],
    hen_weighings: [{ user_id: owner, hen_id: 'h1', weighed_on: '2026-03-01', grams: 710 }],
    hen_photos: [
      { user_id: owner, id: 'p1', hen_id: 'h1', file_path: 'owner/h1/pic.jpg' },
      { user_id: owner, id: 'p2', hen_id: 'h1', photo_url: base + '/storage/v1/object/public/hen-photos/owner/h1/pic.jpg' },
      { user_id: owner, id: 'p3', hen_id: 'h2', photo_url: base + '/storage/v1/object/public/hen-photos/owner/old.jpg' },
      { user_id: owner, id: 'p4', hen_id: 'h3', file_path: 'owner/h3/shared.jpg' },
    ],
    hatchings: [{ user_id: owner, id: 'a' }, { user_id: 'other', id: 'b' }],
    hatch_weeks: [{ user_id: owner, id: 'w1', hatch_id: 'a', week_no: 1 }],
    hatch_observations: [
      { user_id: owner, id: 'obs1', hatch_id: 'a', photo_path: 'owner/a/obs1.jpg' },
      { user_id: owner, id: 'obs2', hatch_id: 'a', photo_path: null },
      { user_id: 'other', id: 'obs3', hatch_id: 'b', photo_path: 'other/b/obs3.jpg' },
    ],
  };
  const writes: Row[] = [];
  const reads: string[] = [];
  const upload = vi.fn(async (_path: string, _bytes: Uint8Array) => ({ error: null }));
  const download = vi.fn(async (key: string) => ({ data: new Blob([key]), error: null }));
  const user = {
    auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
    storage: { from: (bucket: string) => ({ download: (path: string) => download(bucket + '/' + path) }) },
  };
  const admin = {
    rpc: async () => ({ data: 0 }),
    storage: { from: (bucket: string) => {
      if (bucket !== 'backups') throw new Error('Unexpected service storage access');
      return { upload };
    } },
    from: (table: string) => {
      const orders: string[] = [];
      let filter = '';
      return {
        select() { return this; },
        insert() { return this; },
        update(row: Row) { writes.push(row); return this; },
        eq(key: string, value: string) { if (key === 'user_id') filter = value; return this; },
        order(key: string) { orders.push(key); return this; },
        async maybeSingle() { return { data: { user_id: owner, is_lifetime_premium: true } }; },
        async single() { return { data: { id: 'backup' } }; },
        async range(start: number, end: number) {
          expect(filter).toBe(owner);
          reads.push([table, orders.join(','), start].join(':'));
          const visible = (tables[table] ?? []).filter(row => row.user_id === filter);
          return { data: structuredClone(visible.slice(start, end + 1)) };
        },
      };
    },
  };
  let handle!: (req: Request) => Promise<Response>;
  const env = { SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: 'service', SUPABASE_ANON_KEY: 'public' };
  const requireModule = (key: string) => {
    if (key === '../_shared/bundleEntitlement.ts') return { readBundleAccess: async () => ({ active: false }) };
    if (key === 'https://esm.sh/jszip@3.10.1') return Archive;
    if (key === 'https://esm.sh/@supabase/supabase-js@2') return { createClient: (_: string, token: string) => token === 'service' ? admin : user };
    throw new Error(key);
  };
  new Function('require', 'Deno', 'console', 'exports', source)(requireModule, {
    env: { get: (name: keyof typeof env) => env[name] },
    serve: (fn: typeof handle) => { handle = fn; },
  }, { error: vi.fn() }, {});
  const run = () => handle(new Request(base, { method: 'POST', headers: { Authorization: 'Bearer demo' } }));
  const files = () => Object.fromEntries(Object.entries(unzipSync(upload.mock.calls[0][1]))
    .map(([key, bytes]) => [key.slice(key.indexOf('/') + 1), strFromU8(bytes)]));
  return { tables, reads, writes, upload, download, run, files };
}

describe('Plus-backup för kläckning och flock', () => {
  it('exports the account’s eggs, weeks, weights and only attached photos through the signed-in client', async () => {
    const b = setup();
    expect((await b.run()).status).toBe(200);
    expect(b.writes).toMatchObject([{ status: 'completed' }]);
    const files = b.files();
    for (const table of ['flocks', 'hens', 'hatchings', 'hatch_observations', 'hatch_weeks', 'hen_weighings']) {
      expect(files['data/' + table + '.csv']).toContain('user_id');
      const rows = JSON.parse(files['data/' + table + '.json']);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r: Row) => r.user_id === owner)).toBe(true);
    }
    expect(files['hatch-journal/a/obs1.jpg']).toBe('hatch-journal/owner/a/obs1.jpg');
    expect(files['photos/h1/p1-pic.jpg']).toBe('hen-photos/owner/h1/pic.jpg');
    expect(files['photos/h2/p3-old.jpg']).toBe('hen-photos/owner/old.jpg');
    expect(files['portraits/h1.webp']).toBe('hen-images/owner/h1.webp');
    expect(b.download).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(files)).not.toMatch(/token=private|other\/|shared.jpg|obs3/);
  });

  it('uses the full composite key across a boundary with 1001 weights on the same day', async () => {
    const b = setup();
    b.tables.hen_weighings = Array.from({ length: 1001 }, (_, index) => {
      const hen_id = 'bird-' + index;
      b.tables.hens.push({ user_id: owner, id: hen_id });
      return { user_id: owner, hen_id, weighed_on: '2026-03-01', grams: 700 };
    });
    expect((await b.run()).status).toBe(200);
    expect(b.reads.filter(r => r.startsWith('hen_weighings:'))).toEqual([
      'hen_weighings:weighed_on,hen_id:0', 'hen_weighings:weighed_on,hen_id:1000',
    ]);
    const rows = JSON.parse(b.files()['data/hen_weighings.json']);
    expect(new Set(rows.map((row: Row) => row.hen_id)).size).toBe(1001);
  });

  it.each(['other/a/obs1.jpg', 'owner/b/obs1.jpg', 'owner/a/obs2.jpg'])('refuses mismatched journal paths %s', async path => {
    const b = setup();
    b.tables.hatch_observations[0].photo_path = path;
    expect((await b.run()).status).toBe(500);
    expect(b.download).not.toHaveBeenCalled();
    expect(b.upload).not.toHaveBeenCalled();
    expect(b.writes).toMatchObject([{ status: 'failed' }]);
  });

  it('does not fetch unreferenced storage objects when a batch was deleted', async () => {
    const b = setup();
    b.tables.hatchings = b.tables.hatch_weeks = b.tables.hatch_observations = [];
    expect((await b.run()).status).toBe(200);
    expect(b.download.mock.calls.flat().join(' ')).not.toContain('hatch-journal');
    expect(JSON.parse(b.files()['data/hatch_observations.json'])).toEqual([]);
  });

  it('fails with a visible message when a referenced photo disappears during the export', async () => {
    const b = setup();
    b.download.mockImplementation(async key => ({ data: new Blob(key.startsWith('hatch-journal/') ? [] : [key]), error: null }));
    expect((await b.run()).status).toBe(500);
    expect(b.writes).toMatchObject([{ status: 'failed', error_message: expect.stringMatching(/äggkartan.*Ingen ZIP-fil/) }]);
    expect(b.upload).not.toHaveBeenCalled();
  });
});
