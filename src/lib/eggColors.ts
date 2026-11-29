export const shellColors = [
  ['white', 'Vit', '#f9f8f1'],
  ['cream', 'Kräm', '#f0deaf'],
  ['beige', 'Beige', '#dec19d'],
  ['light_brown', 'Ljusbrun', '#c99872'],
  ['brown', 'Brun', '#ac7350'],
  ['dark_brown', 'Mörkbrun', '#794b36'],
  ['green', 'Grön', '#9eaf90'],
  ['olive', 'Olivgrön', '#899358'],
  ['blue', 'Blå', '#a9c9ce'],
  ['pink', 'Rosa', '#ddbab2'],
  ['other', 'Annan färg', '#b8aab9'],
  ['unknown', 'Ej färgbestämd', '#ddd'],
] as const;

export const shellTraitOptions = [
  ['bloom', 'Enbart synlig bloom', 'med enbart synlig bloom'],
  ['speckled', 'Enbart spräckliga', 'med enbart spräckligt skal'],
  ['both', 'Båda egenskaperna', 'med båda egenskaperna'],
] as const;

export type ShellCounts = Record<string, number>;
export type ShellTrait = (typeof shellTraitOptions)[number][0];
type TraitCounts = Partial<Record<ShellTrait, number>>;
export type ShellTraits = Record<string, TraitCounts>;

export type EggShellDetails = {
  shell_colors?: ShellCounts | null;
  shell_traits?: ShellTraits | null;
};

export function colorTotal(counts: ShellCounts) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export function shellColorLabel(key?: string | null) {
  return shellColors.find(([value]) => value === key)?.[1];
}

export function colorSummary(counts?: ShellCounts | null, traits?: ShellTraits | null) {
  return shellColors
    .filter(([key]) => counts?.[key])
    .map(([key, label]) => {
      const marked = shellTraitOptions.flatMap(([trait, , description]) => {
        const quantity = traits?.[key]?.[trait];
        return quantity ? [`${quantity} ${description}`] : [];
      });
      const color = `${label} ${counts![key]}`;
      return marked.length ? `${color} (${marked.join(', ')})` : color;
    })
    .join(' · ');
}

// When switching to a single total, retain all observations under the remaining group.
export function combineShellTraits(traits: ShellTraits, shade: string): ShellTraits {
  const combined: TraitCounts = {};
  for (const group of Object.values(traits)) {
    for (const [trait] of shellTraitOptions) {
      if (group[trait]) combined[trait] = (combined[trait] ?? 0) + group[trait];
    }
  }
  return Object.keys(combined).length ? { [shade]: combined } : {};
}

export function shellTraitError(colors: ShellCounts, traits: ShellTraits): string | null {
  for (const [shade, group] of Object.entries(traits)) {
    const marked = colorTotal(group);
    const available = colors[shade] ?? 0;
    if (marked > available) {
      return `Du har markerat ${marked} av ${available} ägg i gruppen ${shellColorLabel(shade)}. Rätta antalet ägg eller markeringar.`;
    }
  }
  return null;
}

// The quick minus has no color or trait picker. It can remove a marked egg
// unambiguously only when every egg belongs to the same trait group.
export function decrementEggBatch(count: number, traits?: ShellTraits | null) {
  const remaining = count - 1;
  if (!traits || !Object.keys(traits).length) return { count: remaining };
  for (const [shade, group] of Object.entries(traits)) {
    const match = shellTraitOptions.find(([key]) => group[key] === count);
    if (match) return { count: remaining, shell_traits: { [shade]: { [match[0]]: remaining } } };
  }
  throw new Error('Välj vilket ägg du vill ta bort genom att rätta plocket i Äggboken.');
}
