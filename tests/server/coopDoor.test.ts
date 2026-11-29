// @vitest-environment node
import { it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
it('pairs, orders readings, isolates farms and revokes the old credential', async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function public.get_farm_user_ids(uuid) returns setof uuid language sql as $$select $1$$;
 insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
 set test.uid='00000000-0000-4000-8000-000000000001';`);
 await db.exec(await readFile('supabase/migrations/20261129020000_coop_door.sql','utf8'));
 await db.exec('set role authenticated');
 const key=(await db.query<{k:string}>('select pair_coop_door() k')).rows[0].k;
 await db.exec('set role anon');
 const report=(age:number,k=key)=>db.query<{ok:boolean}>("select report_coop_door($1,'closed',now()-$2*interval '1 minute') ok",[k,age]);
 expect((await report(1)).rows[0].ok).toBe(true);
 expect((await report(4)).rows[0].ok).toBe(false);
 await expect(report(20)).rejects.toThrow();
 await expect(db.query('select * from coop_doors')).rejects.toThrow();
 await db.exec("set role authenticated;set test.uid='00000000-0000-4000-8000-000000000002'");
 expect((await db.query('select * from farm_coop_doors()')).rows).toHaveLength(0);
 await db.exec("set test.uid='00000000-0000-4000-8000-000000000001'");
 expect((await db.query('select * from farm_coop_doors()')).rows[0]).toMatchObject({position:'closed'});
 const replacement=(await db.query<{k:string}>('select pair_coop_door() k')).rows[0].k;
 await expect(report(0)).rejects.toThrow();
 await db.query('select disconnect_coop_door()');
 await expect(report(0,replacement)).rejects.toThrow();
 } finally {await db.close()}
},30000);
