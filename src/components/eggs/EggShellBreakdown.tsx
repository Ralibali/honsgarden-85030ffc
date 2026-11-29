import { shellColors, shellTraitOptions, type EggShellDetails } from '@/lib/eggColors';
import { ShellEgg } from './ShellEgg';

export function EggShellBreakdown({ shell_colors: colors, shell_traits: traits }: EggShellDetails) {
  if (!colors || !Object.keys(colors).length) return null;

  return (
    <ul aria-label="Äggfärger i plocket" className="col-span-full flex min-w-0 flex-wrap gap-1.5 text-xs">
      {shellColors.filter(([shade]) => colors[shade] > 0).map(([shade, label]) => (
        <li key={shade} className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-secondary/45 px-2 py-1">
          <span className="inline-flex items-center gap-1 font-medium">
            <ShellEgg shade={shade} size={22} />
            {label} {colors[shade]}
          </span>
          {shellTraitOptions.map(([trait, , description]) => {
            const quantity = traits?.[shade]?.[trait];
            return quantity ? (
              <span key={trait} className="inline-flex items-center gap-1 text-muted-foreground">
                <ShellEgg shade={shade} trait={trait} size={22} />
                {quantity} {description}
              </span>
            ) : null;
          })}
        </li>
      ))}
    </ul>
  );
}
