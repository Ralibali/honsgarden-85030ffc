// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { it, expect } from 'vitest';

it('keeps forecasts private, checks the owner and saves an optional first flock atomically', async () => {
  const db = new PGlite();
  const a = '00000000-0000-4000-8000-000000000001';
  const b = '00000000-0000-4000-8000-000000000002';
  const draft = '00000000-0000-4000-8000-000000000011';
  const replacement = '00000000-0000-4000-8000-000000000012';
  const migration = 'supabase/migrations/20261221170000_private_egg_calculations.sql';
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.flocks (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users, name text);
    `);
    await db.query('insert into auth.users values ($1), ($2)', [a, b]);
    await db.exec(await readFile(migration, 'utf8'));
    const role = async (id: string) => {
      await db.exec('reset role');
      await db.query("select set_config('app.uid', $1, false)", [id]);
      await db.exec(id ? 'set role authenticated' : 'set role anon');
    };
    const save = (user = a, target: string | null = null, createFlock = true, id = draft, previous: string | null = null, qty = 4) =>
      db.query<{flock_id: string; draft_id: string}>(`select * from public.save_egg_calculation(
        $1, $2, $3, current_date, $4, $5, $6, 4.5, 120, 45, 3.5)`, [user, id, previous, target, createFlock, qty]);
    const read = () => db.query('select * from public.egg_calculations');
    await role('');
    await expect(save()).rejects.toThrow(/permission denied/);
    await expect(read()).rejects.toThrow(/permission denied/);
    await role(a);
    await expect(save(b)).rejects.toThrow(/Fel konto/);
    await expect(save(a, null, true, draft, null, 501)).rejects.toThrow(/check constraint/);
    const first = await save();
    const flock = first.rows[0].flock_id;
    expect(flock).toBeTruthy();
    expect((await save()).rows).toEqual(first.rows);
    await expect(save(a, flock, false, replacement)).rejects.toThrow(/har ändrats/);
    await expect(db.query('update public.egg_calculations set hen_count=5')).rejects.toThrow(/permission denied/);
    await role(b);
    expect((await read()).rows).toHaveLength(0);
    expect((await db.query('delete from public.egg_calculations returning *')).rows).toHaveLength(0);
    await expect(save(b, flock, false)).rejects.toThrow(/egen flock/);
    expect((await save(b, null, false)).rows[0].flock_id).toBeNull();
    await role(a);
    expect((await read()).rows).toEqual(first.rows);
    await expect(save(a, flock, false, replacement, draft, 0)).rejects.toThrow(/check constraint/);
    expect((await read()).rows).toEqual(first.rows);
    expect((await save(a, flock, false, replacement, draft)).rows[0].draft_id).toBe(replacement);
    await db.exec('reset role');
    expect((await db.query('select * from public.flocks')).rows).toHaveLength(1);
    await db.query('delete from public.flocks where id=$1', [flock]);
    await role(a);
    expect((await read()).rows).toHaveLength(0);
    await role(b);
    expect((await read()).rows).toHaveLength(1);
    await db.query('delete from public.egg_calculations');
    expect((await read()).rows).toHaveLength(0);
  } finally { await db.close(); }
}, 30_000);
