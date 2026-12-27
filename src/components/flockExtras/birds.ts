import type { Flock, Hen } from '@/lib/api';
import { isIsoDay } from '@/lib/isoDay';
import { isSpecies, hatchSpecies } from '@/lib/hatchSpecies';
import { henTypeLabel } from '@/lib/henHelpers';

export type Weight = { weighed_on: string; grams: number };
export type Bird = Pick<Hen, 'id' | 'name' | 'user_id' | 'flock_id' | 'is_active'>;
export type Group = Pick<Flock, 'id' | 'name' | 'user_id'>;

export function eligibleForMove(birds: Bird[], target: Group) {
  return birds.filter(bird => bird.is_active && bird.user_id === target.user_id && bird.flock_id !== target.id);
}

export function speciesLabel(code: string | null | undefined) {
  return isSpecies(code) ? hatchSpecies[code].label : 'Höns';
}

export function stageLabel(stage: string, species?: string | null) {
  if (!species || species === 'chicken') return henTypeLabel(stage);
  switch (stage) {
    case 'chick': return 'Unge';
    case 'pullet': return 'Ung hona';
    case 'rooster': return 'Hane';
    default: return 'Värpande hona';
  }
}

export function validWeighing(input: string, date: string, lastDay: string, birth?: string | null) {
  return /^\d+$/.test(input) && Number(input) > 0 && Number(input) <= 100000 &&
    isIsoDay(date) && date <= lastDay && (!birth || date >= birth);
}

// A missing week should occupy a full week of horizontal space.
export function weightSeries(entries: Weight[]) {
  const values = [...entries].sort((a, b) => a.weighed_on.localeCompare(b.weighed_on));
  if (!values.length) return [];
  const start = Date.parse(values[0].weighed_on);
  const duration = Date.parse(values[values.length - 1].weighed_on) - start;
  const max = values.reduce((n, value) => Math.max(n, value.grams), 1);
  return values.map(value => ({
    ...value,
    x: duration ? 8 + 284 * ((Date.parse(value.weighed_on) - start) / duration) : 150,
    y: 112 - (value.grams / max) * 104,
  }));
}
