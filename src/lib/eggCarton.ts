import type { EggLog } from '@/lib/api';
import {
  shellColors,
  shellTraitOptions,
  type ShellCounts,
  type ShellTrait,
  type ShellTraits,
} from '@/lib/eggColors';

type CartonHen = { id: string; name: string };
type TraitGroup = { shade: string; trait?: ShellTrait; count: number };

export interface CartonEgg {
  key: string;
  entry: EggLog;
  shade: string;
  trait?: ShellTrait;
  henId?: string;
  henName?: string;
  /** Zero-based position within this registration, not across the whole day. */
  index: number;
}

export interface EggCartonPage {
  eggs: CartonEgg[];
  total: number;
  hasMore: boolean;
}

export const MAX_CARTON_PAGE_SIZE = 120;
const MAX_EGG_COUNT = 2_147_483_647;
const shadeKeys = new Set<string>(shellColors.map(([shade]) => shade));
const traitKeys = new Set<string>(shellTraitOptions.map(([trait]) => trait));

function positiveQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function entryCount(entry: EggLog) {
  return positiveQuantity(entry.count) && entry.count <= MAX_EGG_COUNT ? entry.count : 0;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Saved colors are a snapshot. An older uncolored registration must not acquire
 * a hen's current color. Keep it unknown, including after a hen is renamed or removed.
 * Bad legacy quantities cannot produce more slots than the registration total.
 */
function displayColors(entry: EggLog): ShellCounts {
  let remaining = entryCount(entry);
  const colors: ShellCounts = {};
  const source = isObject(entry.shell_colors) ? entry.shell_colors : {};
  for (const [shade] of shellColors) {
    const quantity = source[shade];
    if (!positiveQuantity(quantity) || remaining === 0) continue;
    const count = Math.min(quantity, remaining);
    colors[shade] = count;
    remaining -= count;
  }
  if (remaining > 0) colors.unknown = (colors.unknown ?? 0) + remaining;
  return colors;
}

function groupsForEntry(entry: EggLog): TraitGroup[] {
  return Object.entries(displayColors(entry)).flatMap(([shade, count]) => {
    let remaining = count;
    const marked: TraitGroup[] = [];
    const source = isObject(entry.shell_traits?.[shade]) ? entry.shell_traits[shade] : {};
    for (const [trait] of shellTraitOptions) {
      const quantity = source[trait];
      if (!positiveQuantity(quantity) || remaining === 0) continue;
      const markedCount = Math.min(quantity, remaining);
      marked.push({ shade, trait, count: markedCount });
      remaining -= markedCount;
    }
    return [...(remaining > 0 ? [{ shade, count: remaining }] : []), ...marked];
  });
}

function eggKey(entry: EggLog, group: TraitGroup, indexInGroup: number) {
  return JSON.stringify([entry.id, group.shade, group.trait ?? 'plain', indexInGroup]);
}

/**
 * Expand only the requested page. Even a very large batch costs at most 120 egg
 * objects; totals and hidden groups never require allocating one object per egg.
 * Callers supply today's rows in their preferred order.
 */
export function buildEggCarton(
  entries: readonly EggLog[],
  hens: readonly CartonHen[] = [],
  options: { offset?: number; limit?: number } = {},
): EggCartonPage {
  const offset = Number.isSafeInteger(options.offset) && options.offset! >= 0 ? options.offset! : 0;
  const requestedLimit = Number.isFinite(options.limit) ? Math.trunc(options.limit!) : 12;
  const limit = Math.max(0, Math.min(MAX_CARTON_PAGE_SIZE, requestedLimit));
  const names = new Map(hens.map(hen => [hen.id, hen.name]));
  const eggs: CartonEgg[] = [];
  let total = 0;

  for (const entry of entries) {
    const count = entryCount(entry);
    const rowStart = total;
    total += count;
    if (count === 0 || total <= offset || rowStart >= offset + limit) continue;

    let groupStart = 0;
    for (const group of groupsForEntry(entry)) {
      const start = Math.max(0, offset - rowStart - groupStart);
      const end = Math.min(group.count, offset + limit - rowStart - groupStart);
      for (let indexInGroup = start; indexInGroup < end; indexInGroup++) {
        eggs.push({
          key: eggKey(entry, group, indexInGroup),
          entry,
          shade: group.shade,
          trait: group.trait,
          henId: entry.hen_id ?? undefined,
          henName: entry.hen_id ? names.get(entry.hen_id) : undefined,
          index: groupStart + indexInGroup,
        });
      }
      groupStart += group.count;
    }
  }

  return { eggs, total, hasMore: offset + eggs.length < total };
}

function validateAppearance(entry: EggLog) {
  const invalid = () => { throw new Error('Äggens färger eller markeringar har ändrats. Ladda om och välj ägget igen.'); };
  if (!entryCount(entry)) invalid();
  const colors = entry.shell_colors;
  const hasColors = isObject(colors) && Object.keys(colors).length > 0;
  if (colors != null && !isObject(colors)) invalid();
  if (hasColors) {
    let total = 0;
    for (const [shade, quantity] of Object.entries(colors!)) {
      if (!shadeKeys.has(shade) || !positiveQuantity(quantity)) invalid();
      total += quantity;
    }
    if (total !== entry.count) invalid();
  }
  if (entry.shell_traits != null && !isObject(entry.shell_traits)) invalid();
  for (const [shade, traits] of Object.entries(entry.shell_traits ?? {})) {
    if (!hasColors || !colors![shade] || !isObject(traits) || !Object.keys(traits).length) invalid();
    let marked = 0;
    for (const [trait, quantity] of Object.entries(traits)) {
      if (!traitKeys.has(trait) || !positiveQuantity(quantity)) invalid();
      marked += quantity!;
    }
    if (marked > colors![shade]) invalid();
  }
}

/**
 * Move exactly one egg between the disjoint plain/bloom/speckled/both groups.
 * The original row is the concurrency snapshot passed to api.updateEggRecord.
 * Its count, date, other colors and every unrelated observation stay intact.
 */
export function changeCartonEggTrait(
  egg: CartonEgg,
  nextTrait?: ShellTrait,
): Pick<EggLog, 'date' | 'count' | 'shell_colors' | 'shell_traits'> {
  const { entry } = egg;
  validateAppearance(entry);
  if (nextTrait !== undefined && !traitKeys.has(nextTrait)) throw new Error('Välj en giltig skalegenskap.');

  let groupStart = 0;
  const selected = groupsForEntry(entry).find(group => {
    const indexInGroup = egg.index - groupStart;
    const matches = Number.isSafeInteger(egg.index) && indexInGroup >= 0 && indexInGroup < group.count
      && group.shade === egg.shade && group.trait === egg.trait
      && egg.key === eggKey(entry, group, indexInGroup);
    groupStart += group.count;
    return matches;
  });
  if (!selected) throw new Error('Ägget finns inte längre i plocket. Ladda om och välj ett ägg igen.');

  const traits: ShellTraits = Object.fromEntries(
    Object.entries(entry.shell_traits ?? {}).map(([shade, group]) => [shade, { ...group }]),
  );
  const group = { ...traits[egg.shade] };
  if (egg.trait) {
    const remaining = (group[egg.trait] ?? 0) - 1;
    if (remaining > 0) group[egg.trait] = remaining;
    else delete group[egg.trait];
  }
  if (nextTrait) group[nextTrait] = (group[nextTrait] ?? 0) + 1;
  if (Object.keys(group).length) traits[egg.shade] = group;
  else delete traits[egg.shade];

  const changes: Pick<EggLog, 'date' | 'count' | 'shell_colors' | 'shell_traits'> = {
    date: entry.date,
    count: entry.count,
    shell_traits: Object.keys(traits).length ? traits : null,
  };
  if (entry.shell_colors && Object.keys(entry.shell_colors).length) {
    changes.shell_colors = { ...entry.shell_colors };
  } else if (Object.keys(traits).length) {
    // Unknown is an explicit group whenever it has an observation, so it remains
    // valid without inventing a color from the hen's current profile.
    changes.shell_colors = { unknown: entry.count };
  } else if (entry.shell_colors !== undefined) {
    changes.shell_colors = entry.shell_colors === null ? null : {};
  }
  return changes;
}
