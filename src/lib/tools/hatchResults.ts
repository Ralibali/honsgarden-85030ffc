import { addDaysIso, daysBetweenIso } from '@/lib/isoDay';
import { hatchSpecies, type Species } from '@/lib/hatchSpecies';
import { computeHatchPlan } from './hatchCalculator';

function quantity(value: string) {
  return /^\d{1,6}$/.test(value.trim()) ? Number(value) : NaN;
}

export function hatchRates(set: string, fertile: string, hatched: string) {
  const count = quantity(set);
  const known = fertile.trim() === '' ? null : quantity(fertile);
  const chicks = hatched.trim() === '' ? null : quantity(hatched);
  if (!count || (known === null && chicks === null)) return null;
  if (known !== null && (!Number.isFinite(known) || known > count)) return null;
  if (chicks !== null && (!Number.isFinite(chicks) || chicks > (known ?? count))) return null;
  return {
    hatchRate: chicks === null ? null : (chicks / count) * 100,
    fertility: known === null ? null : (known / count) * 100,
    fertileHatchRate: !known || chicks === null ? null : (chicks / known) * 100,
  };
}

export function chickCost(raised: string, expenses: string[]) {
  const count = quantity(raised);
  if (!count || !expenses.some((v) => v.trim() !== '')) return null;
  let ore = 0;
  for (const raw of expenses) {
    if (!raw.trim()) continue;
    const value = raw.trim().replace(',', '.');
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) return null;
    ore += Math.round(Number(value) * 100);
  }
  return { total: ore / 100, perChick: ore / 100 / count };
}

export function speciesPlan(startDate: string, species: Species) {
  const { minDays, maxDays, days } = hatchSpecies[species];
  const plan = computeHatchPlan(startDate, days);
  if (!plan) return null;
  const first = addDaysIso(startDate, minDays)!;
  const last = addDaysIso(startDate, maxDays)!;
  if (last.length !== 10) return null;
  return { ...plan, first, last, period: first === last ? first : first + ' – ' + last };
}

export function chickWeek(hatched: string, today: string) {
  const age = daysBetweenIso(hatched, today);
  return age === null || age < 0 ? null : Math.floor(age / 7) + 1;
}

// Blank ancestors must stay unknown. Two identical ring numbers refer to the same bird.
export const ringFields = [
  ['self', 'Ringnummer'],
  ['mother', 'Mor'],
  ['father', 'Far'],
  ['motherMother', 'Mormor'],
  ['motherFather', 'Morfar'],
  ['fatherMother', 'Farmor'],
  ['fatherFather', 'Farfar'],
] as const;
export type Rings = Partial<Record<(typeof ringFields)[number][0], string>>;
export function familyBirds(inputs: Rings) {
  const id = (key: keyof Rings) => inputs[key]?.trim().toUpperCase() || null;
  const bird = (key: keyof Rings, mother?: keyof Rings, father?: keyof Rings) => ({
    id: id(key)!,
    name: id(key)!,
    mother_id: mother ? id(mother) : null,
    father_id: father ? id(father) : null,
  });
  return [
    bird('self', 'mother', 'father'),
    bird('mother', 'motherMother', 'motherFather'),
    bird('father', 'fatherMother', 'fatherFather'),
    ...ringFields.slice(3).map(([key]) => bird(key)),
  ].filter((b) => b.id !== null);
}
