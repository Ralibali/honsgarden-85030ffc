// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

it('preserves the twelve-egg collection, hen defaults, historical colours and count corrections', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create table hens(id int primary key,user_id int);
      create table egg_logs(id int primary key,hen_id int,user_id int,count int);
      create function get_farm_user_ids(int) returns setof int language sql as $$select $1$$;
      insert into hens values(1,1);
      insert into egg_logs values(1,1,1,2);`);
    await db.exec(
      await readFile(
        'supabase/migrations/20261129120000_egg_shell_colors.sql',
        'utf8'
      )
    );
    const mixed = { dark_brown: 4, green: 3, blue: 4, beige: 1 };
    await db.query(
      'insert into egg_logs(id,user_id,count,shell_colors) values(2,1,12,$1)',
      [mixed]
    );
    expect(
      (await db.query('select count,shell_colors from egg_logs where id=2'))
        .rows[0]
    ).toEqual({ count: 12, shell_colors: mixed });
    await expect(
      db.query('update egg_logs set count=11 where id=2')
    ).rejects.toThrow(/per färg/);
    await db.exec(
      "update hens set shell_color='green';insert into egg_logs(id,hen_id,user_id,count) values(3,1,1,4);update hens set shell_color='blue';update egg_logs set count=3 where id=3"
    );
    expect(
      (await db.query('select shell_colors from egg_logs where id=3')).rows[0]
    ).toEqual({ shell_colors: { green: 3 } });
    expect(
      (await db.query('select shell_colors from egg_logs where id=1')).rows[0]
    ).toEqual({ shell_colors: null });
    await expect(
      db.query('update egg_logs set shell_colors=$1 where id=2', [
        { green: -1, beige: 13 },
      ])
    ).rejects.toThrow();
    await db.query('update egg_logs set count=11,shell_colors=$1 where id=2', [
      { ...mixed, blue: 3 },
    ]);
  } finally {
    await db.close();
  }
}, 30000);
