// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

type Bucket = { id: string; file_size_limit: number | null; allowed_mime_types: string[] | null };

const migration = readFile(new URL('../../supabase/migrations/20261214230200_limit_user_image_buckets.sql', import.meta.url), 'utf8');
const rollback = readFile(new URL('../../supabase/rollback/20261214230200_limit_user_image_buckets.rollback.sql', import.meta.url), 'utf8');
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/heic', 'image/heif'];
const dbs: PGlite[] = [];

async function database(settings: Record<string, [number | null, string[] | null]>) {
  const db = new PGlite();
  dbs.push(db);
  await db.exec(`
    create role anon; create role authenticated;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean default false,
      file_size_limit bigint, allowed_mime_types text[]);
  `);
  for (const [id, [limit, types]] of Object.entries(settings)) {
    await db.query('insert into storage.buckets(id, name, file_size_limit, allowed_mime_types) values ($1, $1, $2, $3)', [id, limit, types]);
  }
  return db;
}

async function buckets(db: PGlite) {
  const { rows } = await db.query<Bucket>('select id, file_size_limit, allowed_mime_types from storage.buckets order by id');
  return Object.fromEntries(rows.map((row) => [row.id, { limit: row.file_size_limit === null ? null : Number(row.file_size_limit), types: row.allowed_mime_types }]));
}

afterEach(async () => {
  await Promise.all(dbs.splice(0).map((db) => db.close()));
});

describe('image bucket limits', () => {
  it('limits both user image buckets and leaves other buckets alone', async () => {
    const db = await database({ 'egg-sale-images': [null, null], 'hen-photos': [null, null], 'hen-images': [2097152, ['image/png']] });
    await db.exec(await migration);
    expect(await buckets(db)).toEqual({
      'egg-sale-images': { limit: 5242880, types: IMAGE_TYPES },
      'hen-photos': { limit: 5242880, types: IMAGE_TYPES },
      'hen-images': { limit: 2097152, types: ['image/png'] },
    });
  });

  it('restores custom limits set before the migration', async () => {
    const before = {
      'egg-sale-images': [1048576, ['image/jpeg', 'application/pdf']] as [number, string[]],
      'hen-photos': [20971520, null] as [number, null],
      'hen-images': [2097152, ['image/png']] as [number, string[]],
    };
    const db = await database(before);
    await db.exec(await migration);
    await db.exec(await rollback);
    expect(await buckets(db)).toEqual({
      'egg-sale-images': { limit: 1048576, types: ['image/jpeg', 'application/pdf'] },
      'hen-photos': { limit: 20971520, types: null },
      'hen-images': { limit: 2097152, types: ['image/png'] },
    });
  });

  it('restores no limits when the buckets had none', async () => {
    const db = await database({ 'egg-sale-images': [null, null], 'hen-photos': [null, null] });
    await db.exec(await migration);
    await db.exec(await rollback);
    expect(await buckets(db)).toEqual({
      'egg-sale-images': { limit: null, types: null },
      'hen-photos': { limit: null, types: null },
    });
  });

  it('keeps the original settings when the migration runs twice', async () => {
    const db = await database({ 'egg-sale-images': [3145728, ['image/png']], 'hen-photos': [null, null] });
    await db.exec(await migration);
    await db.exec(await migration);
    await db.exec(await rollback);
    expect((await buckets(db))['egg-sale-images']).toEqual({ limit: 3145728, types: ['image/png'] });
  });

  it('removes the backup schema after the rollback', async () => {
    const db = await database({ 'egg-sale-images': [null, null], 'hen-photos': [null, null] });
    await db.exec(await migration);
    await db.exec(await rollback);
    const { rows } = await db.query("select 1 from pg_namespace where nspname = 'migration_backup'");
    expect(rows).toHaveLength(0);
  });

  it('keeps the backup out of reach of API roles', async () => {
    const db = await database({ 'egg-sale-images': [null, null], 'hen-photos': [null, null] });
    await db.exec(await migration);
    for (const role of ['anon', 'authenticated']) {
      const { rows } = await db.query<{ usable: boolean; readable: boolean }>(
        `select has_schema_privilege($1, 'migration_backup', 'usage') as usable,
                has_table_privilege($1, 'migration_backup.storage_bucket_settings', 'select') as readable`, [role]);
      expect(rows[0]).toEqual({ usable: false, readable: false });
    }
  });
});
