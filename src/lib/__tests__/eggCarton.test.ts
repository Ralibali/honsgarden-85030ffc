import { describe, expect, it } from 'vitest';
import type { EggLog } from '@/lib/api';
import {
  buildEggCarton,
  changeCartonEggTrait,
  MAX_CARTON_PAGE_SIZE,
} from '@/lib/eggCarton';

const row = (changes: Partial<EggLog> = {}): EggLog => ({
  id: 'egg-row',
  user_id: 'owner',
  client_id: 'offline-key',
  count: 1,
  date: '2026-12-11',
  created_at: '2026-12-11T08:30:00Z',
  hen_id: 'hen-blue',
  flock_id: 'flock',
  notes: 'Keep this note',
  weather: { temperature: 4 },
  shell_colors: null,
  shell_traits: null,
  ...changes,
});

describe('dashboard egg carton', () => {
  it('uses each saved color and resolves the hen without borrowing another hen’s color', () => {
    const rows = [
      row({ id: 'brown', hen_id: 'hen-brown', shell_colors: { dark_brown: 1 } }),
      row({ id: 'green', hen_id: 'hen-green', shell_colors: { green: 1 } }),
      row({ id: 'blue', shell_colors: { blue: 1 } }),
    ];
    const page = buildEggCarton(rows, [
      { id: 'hen-brown', name: 'Bruna' },
      { id: 'hen-green', name: 'Greta' },
      { id: 'hen-blue', name: 'Blanka' },
    ]);
    expect(page.eggs.map(egg => [egg.shade, egg.henName])).toEqual([
      ['dark_brown', 'Bruna'], ['green', 'Greta'], ['blue', 'Blanka'],
    ]);
    expect(page).toMatchObject({ total: 3, hasMore: false });
    expect(new Set(page.eggs.map(egg => egg.key)).size).toBe(3);
  });

  it('keeps older uncolored eggs unknown even when their hen now has a color', () => {
    const hens = [{ id: 'hen-blue', name: 'Blanka', shell_color: 'blue' }];
    const page = buildEggCarton([row({ count: 2 })], hens);
    expect(page.eggs.map(egg => egg.shade)).toEqual(['unknown', 'unknown']);
    expect(page.eggs.every(egg => egg.henName === 'Blanka')).toBe(true);
  });

  it('retains the saved appearance when a hen is renamed, recolored or removed', () => {
    const entry = row({ shell_colors: { green: 1 }, shell_traits: { green: { both: 1 } } });
    const hens = [{ id: 'hen-blue', name: 'New name', shell_color: 'blue' }];
    const known = buildEggCarton([entry], hens).eggs[0];
    const removed = buildEggCarton([entry], []).eggs[0];
    expect(known).toMatchObject({ shade: 'green', trait: 'both', henName: 'New name' });
    expect(removed).toMatchObject({ shade: 'green', trait: 'both', henId: 'hen-blue' });
    expect(removed.henName).toBeUndefined();
    expect(known.key).toBe(removed.key);
  });

  it('expands disjoint marks exactly once, including plain eggs and several colors', () => {
    const entry = row({
      count: 8,
      shell_colors: { blue: 5, dark_brown: 3 },
      shell_traits: { blue: { bloom: 1, speckled: 1, both: 2 }, dark_brown: { speckled: 1 } },
    });
    const page = buildEggCarton([entry]);
    expect(page.total).toBe(8);
    expect(page.eggs.map(egg => [egg.shade, egg.trait])).toEqual([
      ['dark_brown', undefined], ['dark_brown', undefined], ['dark_brown', 'speckled'],
      ['blue', undefined], ['blue', 'bloom'], ['blue', 'speckled'], ['blue', 'both'], ['blue', 'both'],
    ]);
    expect(page.eggs.map(egg => egg.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('pages across registrations and marks without losing or duplicating eggs', () => {
    const entries = [
      row({ id: 'first', count: 7, shell_colors: { blue: 7 }, shell_traits: { blue: { bloom: 3 } } }),
      row({ id: 'second', count: 9, shell_colors: { green: 9 } }),
    ];
    const first = buildEggCarton(entries);
    const second = buildEggCarton(entries, [], { offset: 12 });
    const all = buildEggCarton(entries, [], { limit: 30 });
    expect(first).toMatchObject({ total: 16, hasMore: true });
    expect(second).toMatchObject({ total: 16, hasMore: false });
    expect(first.eggs).toHaveLength(12);
    expect(second.eggs).toHaveLength(4);
    expect([...first.eggs, ...second.eggs].map(egg => egg.key)).toEqual(all.eggs.map(egg => egg.key));
    expect(buildEggCarton(entries, [], { offset: 20 }).eggs).toEqual([]);
  });

  it('bounds allocations even for the largest database count and an excessive page request', () => {
    const entry = row({ count: 2_147_483_647, shell_colors: { blue: 2_147_483_647 } });
    const first = buildEggCarton([entry], [], { limit: Number.MAX_SAFE_INTEGER });
    const last = buildEggCarton([entry], [], { offset: 2_147_483_645 });
    expect(first.eggs).toHaveLength(MAX_CARTON_PAGE_SIZE);
    expect(first.total).toBe(2_147_483_647);
    expect(last.eggs).toHaveLength(2);
    expect(last.hasMore).toBe(false);
    expect(last.eggs.map(egg => egg.index)).toEqual([2_147_483_645, 2_147_483_646]);
  });

  it('does not turn corrupt quantities or zero checks into extra eggs', () => {
    const malformed = row({
      count: 4,
      shell_colors: { blue: 2, green: -8, pink: NaN, white: 0.5 },
      shell_traits: { blue: { bloom: 7, speckled: -1 } },
    });
    const page = buildEggCarton([
      row({ id: 'zero', count: 0 }), row({ id: 'invalid', count: Infinity }), malformed,
    ]);
    expect(page.total).toBe(4);
    expect(page.eggs.map(egg => [egg.shade, egg.trait])).toEqual([
      ['blue', 'bloom'], ['blue', 'bloom'], ['unknown', undefined], ['unknown', undefined],
    ]);
    expect(() => changeCartonEggTrait(page.eggs[0], 'speckled')).toThrow('Ladda om');
  });
});

describe('one egg’s appearance', () => {
  const mixed = () => row({
    count: 7,
    shell_colors: { blue: 5, green: 2 },
    shell_traits: { blue: { bloom: 1, speckled: 1, both: 1 }, green: { both: 1 } },
  });

  it('moves one plain egg to both without changing totals or other marks', () => {
    const entry = mixed();
    const before = structuredClone(entry);
    const egg = buildEggCarton([entry]).eggs.find(egg => egg.shade === 'blue' && !egg.trait)!;
    const changes = changeCartonEggTrait(egg, 'both');
    expect(changes).toEqual({
      count: 7, date: entry.date, shell_colors: { blue: 5, green: 2 },
      shell_traits: { blue: { bloom: 1, speckled: 1, both: 2 }, green: { both: 1 } },
    });
    expect(entry).toEqual(before);
    expect({ ...entry, ...changes }).toMatchObject({
      id: entry.id, user_id: entry.user_id, hen_id: entry.hen_id, flock_id: entry.flock_id,
      notes: entry.notes, weather: entry.weather, client_id: entry.client_id,
    });
  });

  it('switches one marked egg between the disjoint groups and prunes a zero group', () => {
    const entry = mixed();
    const egg = buildEggCarton([entry]).eggs.find(egg => egg.shade === 'blue' && egg.trait === 'both')!;
    const changes = changeCartonEggTrait(egg, 'speckled');
    expect(changes.shell_traits).toEqual({ blue: { bloom: 1, speckled: 2 }, green: { both: 1 } });
    expect(changes.shell_colors).toEqual(entry.shell_colors);
    expect(changes.count).toBe(entry.count);
  });

  it('removes only the selected observation and uses null when the last mark is removed', () => {
    const entry = row({ count: 2, shell_colors: { blue: 2 }, shell_traits: { blue: { both: 1 } } });
    const egg = buildEggCarton([entry]).eggs.find(egg => egg.trait === 'both')!;
    expect(changeCartonEggTrait(egg)).toEqual({
      date: entry.date, count: 2, shell_colors: { blue: 2 }, shell_traits: null,
    });
  });

  it('can change another egg from the updated snapshot without losing the first mark', () => {
    const original = row({ count: 3, shell_colors: { blue: 3 } });
    const first = buildEggCarton([original]).eggs[0];
    const updated = { ...original, ...changeCartonEggTrait(first, 'bloom') };
    const second = buildEggCarton([updated]).eggs.find(egg => !egg.trait)!;
    const changes = changeCartonEggTrait(second, 'speckled');
    expect(changes.shell_traits).toEqual({ blue: { bloom: 1, speckled: 1 } });
    expect(buildEggCarton([{ ...updated, ...changes }]).eggs).toHaveLength(3);
  });

  it('materializes an unknown color group when an uncolored egg receives a mark', () => {
    const entry = row({ count: 3 });
    expect(changeCartonEggTrait(buildEggCarton([entry]).eggs[1], 'bloom')).toEqual({
      date: entry.date, count: 3, shell_colors: { unknown: 3 }, shell_traits: { unknown: { bloom: 1 } },
    });
    expect(entry.shell_colors).toBeNull();
  });

  it('does not invent a color distribution when an uncolored egg is saved unchanged', () => {
    const entry = row({ count: 3 });
    expect(changeCartonEggTrait(buildEggCarton([entry]).eggs[1])).toEqual({
      date: entry.date, count: 3, shell_colors: null, shell_traits: null,
    });
  });

  it('rejects a stale or fabricated slot instead of editing a different egg', () => {
    const entry = mixed();
    const egg = buildEggCarton([entry]).eggs.find(egg => egg.shade === 'blue' && egg.trait === 'both')!;
    expect(() => changeCartonEggTrait({ ...egg, index: 999 }, 'bloom')).toThrow('välj ett ägg igen');
    expect(() => changeCartonEggTrait({ ...egg, shade: 'green' }, 'bloom')).toThrow('välj ett ägg igen');
    expect(() => changeCartonEggTrait({ ...egg, key: 'different-egg' }, 'bloom')).toThrow('välj ett ägg igen');
    const changed = { ...entry, shell_traits: { blue: { bloom: 1, speckled: 2 }, green: { both: 1 } } };
    expect(() => changeCartonEggTrait({ ...egg, entry: changed }, 'bloom')).toThrow('välj ett ägg igen');
  });
});
