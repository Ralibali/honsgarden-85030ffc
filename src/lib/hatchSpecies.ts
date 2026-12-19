/** Plan dates, not care instructions. For an interval the first day drives reminders. */
const source = 'https://extension.msstate.edu/agriculture/livestock/poultry/important-incubation-factors';
function period(label: string, days: number, maxDays = days) {
  return { label, days, minDays: days, maxDays, source };
}

export const hatchSpecies = {
  chicken: period('Höns', 21),
  duck: period('Anka', 28),
  muscovy: period('Myskanka', 35, 37),
  quail: period('Japansk vaktel', 17),
  goose: period('Gås', 28, 34),
  turkey: period('Kalkon', 28),
};
export type Species = keyof typeof hatchSpecies;
export const speciesKeys = Object.keys(hatchSpecies) as Species[];
export function isSpecies(value: unknown): value is Species {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(hatchSpecies, value);
}
