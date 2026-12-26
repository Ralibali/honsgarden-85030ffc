import { describe, expect, it } from 'vitest';
import { checkKinship } from '@/components/breeding/kinship';
import { speciesKeys } from '@/lib/hatchSpecies';
import { chickCost, chickWeek, familyBirds, hatchRates, speciesPlan } from '../hatchResults';

describe('kläckningsprocent och befruktningsgrad', () => {
  it('anger rätt nämnare även vid olika totaler', () => {
    expect(hatchRates('20', '10', '8')).toEqual({ hatchRate: 40, fertility: 50, fertileHatchRate: 80 });
  });
  it('behandlar okänt, noll och ej tillämpligt separat', () => {
    expect(hatchRates('20', '', '0')).toEqual({ hatchRate: 0, fertility: null, fertileHatchRate: null });
    expect(hatchRates('20', '0', '0')).toEqual({ hatchRate: 0, fertility: 0, fertileHatchRate: null });
    expect(hatchRates('20', '12', '')).toEqual({ hatchRate: null, fertility: 60, fertileHatchRate: null });
  });
  it.each([
    ['2', '3', '1'],
    ['0', '0', '0'],
    ['2', '1', '2'],
    ['2', '', '3'],
    ['3', '-1', '1'],
    ['2.5', '2', '1'],
    ['8', '1e1', '0'],
    ['4', '', ''],
  ])('avvisar %s, %s, %s', (a, b, c) => {
    expect(hatchRates(a, b, c)).toBeNull();
  });
});

describe('kostnad för kycklingar', () => {
  it('räknar i ören, godtar svenskt och engelskt decimaltecken', () => {
    expect(chickCost('5', ['300', '1,30', '12.35', ''])).toEqual({ total: 313.65, perChick: 62.73 });
    expect(chickCost('1', ['0'])).toEqual({ total: 0, perChick: 0 });
  });
  it('avvisar tomma och omöjliga belopp och antal', () => {
    for (const entry of ['', '-1', '1,232', '.5', '1e2', 'NaN']) expect(chickCost('5', [entry])).toBeNull();
    for (const entry of ['', '-1', '1,5', '0']) expect(chickCost(entry, ['100'])).toBeNull();
  });
});

describe('kalendrar', () => {
  it('hanterar varierande ruvningstider över nyår', () => {
    expect(speciesPlan('2026-12-19', 'muscovy')?.period).toBe('2027-01-23 – 2027-01-25');
    expect(speciesPlan('2026-12-19', 'chicken')?.period).toBe('2027-01-09');
    expect(speciesPlan('2026-02-29', 'chicken')).toBeNull();
    expect(speciesPlan('9999-12-31', 'goose')).toBeNull();
  });
  it('visar aldrig hönsråd i andra arters kalender', () => {
    for (const key of speciesKeys.filter((name) => name !== 'chicken')) {
      const plan = speciesPlan('2026-03-26', key)!;
      expect(plan.milestones.map((item) => item.day)).toEqual([0, plan.incubationDays]);
    }
  });
  it('börjar på vecka ett och byter vecka efter sju kalenderdygn även vid sommartid', () => {
    expect(chickWeek('2026-03-26', '2026-03-25')).toBeNull();
    expect(chickWeek('2026-03-26', '2026-03-26')).toBe(1);
    expect(chickWeek('2026-03-26', '2026-04-01')).toBe(1);
    expect(chickWeek('2026-03-26', '2026-04-02')).toBe(2);
  });
});

describe('ringnummer', () => {
  it('kopplar samma individ över två generationer och skickar inga fejkade id:n', () => {
    const a = familyBirds({ self: ' 1A', mother: '2', motherFather: 'A0' });
    const b = familyBirds({ self: '3b', father: 'a0 ' });
    expect(a.map((bird) => bird.id)).toEqual(['1A', '2', 'A0']);
    expect(checkKinship([...a, ...b], '1A', '3B', 2).kind).toBe('related');
  });
  it('tolkar inte två tomma föräldrar som samma individ', () => {
    const group = [...familyBirds({ self: '1' }), ...familyBirds({ self: '2' })];
    expect(checkKinship(group, '1', '2', 2).kind).toBe('unknown');
  });
});
