import { describe, it, expect } from 'vitest';
import { hatchStats, type HatchRow } from './hatchStats';

const first: HatchRow = {
  id: 'a', name: 'April', species: 'chicken', breed: 'Skånsk blommehöna', set_date: '2026-04-04',
  breeding_pair_id: 'pair1', pairName: 'Gården', incubator_type: 'Mini II', eggs_set: 10, eggs_hatched: 9,
};
const second = { ...first, id: 'b', breeding_pair_id: 'pair2', incubator_type: ' MINI  II ', breed: 'skånsk Blommehöna ', eggs_set: 5, eggs_hatched: 0 };

describe('kläckresultat', () => {
  it('räknar på insatta ägg även för en kull med noll kläckta', () => {
    const stats = hatchStats([first, second], 'breed');
    expect(stats.groups).toHaveLength(1);
    expect(stats).toMatchObject({ eggs: 15, chicks: 9, batches: 2 });
    expect(stats.groups[0].chicks / stats.groups[0].eggs).toBe(0.6);
  });
  it('skiljer på saknat resultat och ogiltiga antal', () => {
    const stats = hatchStats([
      first, { ...first, eggs_set: 0 }, { ...first, eggs_hatched: null },
      { ...first, eggs_hatched: 12 }, { ...first, eggs_hatched: -1 }, { ...first, eggs_hatched: 1.5 },
    ], 'breed');
    expect(stats).toMatchObject({ missing: 1, invalid: 4, eggs: 10, chicks: 9, batches: 1 });
  });
  it('skiljer på art och avelspar även när visningsnamnen är samma', () => {
    expect(hatchStats([first, second], 'breeding_pair_id').groups).toHaveLength(2);
    const duck = { ...second, species: 'duck' };
    expect(hatchStats([first, duck], 'breed').groups).toHaveLength(2);
    expect(hatchStats([first, duck], 'species').groups.map(g => g.label)).toEqual(['Höns', 'Anka']);
    expect(hatchStats([first, duck], 'incubator_type').groups).toHaveLength(1);
  });
  it('bevarar äldre loggar utan maskin, ras och föräldrapar', () => {
    const legacy = { ...first, incubator_type: null, breed: null, breeding_pair_id: null, pairName: undefined };
    expect(hatchStats([legacy], 'incubator_type').groups[0].label).toBe('Maskin saknas');
    expect(hatchStats([legacy], 'breed').groups[0].label).toBe('Ras saknas · Höns');
    expect(hatchStats([legacy], 'breeding_pair_id').groups[0].label).toBe('Avelspar saknas');
  });
});
