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

it('keeps shell observations within each color, including after old-client corrections', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create table hens(id int primary key, user_id int);
      create table egg_logs(id int primary key, hen_id int, user_id int, count int);
      create function get_farm_user_ids(int) returns setof int language sql as $$select $1$$;
      insert into hens values (1,1);
      insert into egg_logs values (1,1,1,12);`);
    for (const name of ['20261129120000_egg_shell_colors', '20261129123000_egg_shell_traits']) {
      await db.exec(await readFile(`supabase/migrations/${name}.sql`, 'utf8'));
    }
    expect((await db.query('select shell_traits from egg_logs where id=1')).rows).toEqual([{ shell_traits: null }]);

    const colors = { dark_brown: 4, green: 3, blue: 4, beige: 1 };
    const traits = { dark_brown: { speckled: 2, both: 1 }, green: { bloom: 3 } };
    await db.query('update egg_logs set shell_colors=$1, shell_traits=$2 where id=1', [colors, traits]);
    expect((await db.query('select count, shell_colors, shell_traits from egg_logs where id=1')).rows[0])
      .toEqual({ count: 12, shell_colors: colors, shell_traits: traits });

    for (const invalid of [
      { dark_brown: { both: 3, bloom: 2 } }, { white: { bloom: 1 } }, { blue: { speckled: -1 } },
      { blue: { both: 1.5 } }, { green: { bloom: '2' } }, { green: { other: 1 } }, { blue: [] }, [],
    ]) {
      await expect(db.query('update egg_logs set shell_traits=$1::jsonb where id=1', [JSON.stringify(invalid)]))
        .rejects.toMatchObject({ code: '23514' });
    }
    await expect(db.query('update egg_logs set shell_colors=$1 where id=1', [{ ...colors, green: 2, beige: 2 }]))
      .rejects.toThrow('Fler ägg');
    await db.exec("update hens set shell_color='blue'");
    await db.query('insert into egg_logs(id,hen_id,user_id,count,shell_traits) values(2,1,1,2,$1)', [{ blue: { both: 2 } }]);
    await expect(db.exec('update egg_logs set count=1 where id=2')).rejects.toThrow('Fler ägg');
    await db.query('update egg_logs set count=1,shell_traits=$1 where id=2', [{ blue: { both: 1 } }]);
    await db.exec('update egg_logs set count=0,shell_traits=null where id=2');
    expect((await db.query('select count,shell_traits from egg_logs where id=2')).rows[0]).toEqual({ count: 0, shell_traits: null });
  } finally {
    await db.close();
  }
}, 30000);
