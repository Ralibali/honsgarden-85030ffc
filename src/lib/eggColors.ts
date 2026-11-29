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

export type ShellCounts = Record<string, number>;
export function colorTotal(counts: ShellCounts) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}
export function colorSummary(counts?: ShellCounts | null) {
  return shellColors
    .filter(([key]) => counts?.[key])
    .map(([key, label]) => label + ' ' + counts![key])
    .join(' · ');
}
export function shellColorLabel(key?: string | null) {
  return shellColors.find(([value]) => value === key)?.[1];
}
