import { hatchSpecies, isSpecies } from '@/lib/hatchSpecies';

export type HatchRow = {
  id: string;
  name: string;
  set_date: string;
  species: string;
  breed: string | null;
  incubator_type: string | null;
  breeding_pair_id: string | null;
  pairName?: string;
  eggs_set: number;
  eggs_hatched: number | null;
};

export const dimensions = { breed: 'Ras', species: 'Art', incubator_type: 'Maskin', breeding_pair_id: 'Avelspar' };
export type Dimension = keyof typeof dimensions;
type Recorded = HatchRow & { eggs_hatched: number };
type Group = { key: string; label: string; rows: Recorded[]; eggs: number; chicks: number };

function groupName(row: HatchRow, by: Dimension) {
  const species = isSpecies(row.species) ? hatchSpecies[row.species].label : 'Okänd art';
  if (by === 'species') return { key: row.species, label: species };
  if (by === 'breeding_pair_id') return {
    key: row.breeding_pair_id || '',
    label: row.pairName || (row.breeding_pair_id ? 'Okänt avelspar' : 'Avelspar saknas'),
  };
  const display = row[by]?.trim().replace(/\s+/g, ' ');
  const key = display?.toLocaleLowerCase('sv-SE') || '';
  if (by === 'breed')
    return { key: row.species + '/' + key, label: (display || 'Ras saknas') + ' · ' + species };
  return { key, label: display || 'Maskin saknas' };
}

/** A zero result is a real outcome. Null means the outcome is still unknown.
 * Rates are calculated from the sum of eggs, not the mean of batch rates.
 */
export function hatchStats(rows: readonly HatchRow[], by: Dimension) {
  const groups = new Map<string, Group>();
  let eggs = 0, chicks = 0, batches = 0, invalid = 0, missing = 0;
  for (const row of rows) {
    if (row.eggs_hatched == null) {
      missing++;
      continue;
    }
    if (!Number.isSafeInteger(row.eggs_set) || row.eggs_set < 1 ||
        !Number.isSafeInteger(row.eggs_hatched) || row.eggs_hatched < 0 || row.eggs_hatched > row.eggs_set) {
      invalid++;
      continue;
    }
    const group = groupName(row, by);
    const existing = groups.get(group.key) ?? { ...group, rows: [], eggs: 0, chicks: 0 };
    existing.rows.push({ ...row, eggs_hatched: row.eggs_hatched });
    eggs += row.eggs_set;
    chicks += row.eggs_hatched;
    batches++;
    existing.eggs += row.eggs_set;
    existing.chicks += row.eggs_hatched;
    groups.set(group.key, existing);
  }
  return {
    eggs, chicks, batches, missing, invalid,
    groups: [...groups.values()].sort((a, b) => b.eggs - a.eggs || a.label.localeCompare(b.label, 'sv')),
  };
}
