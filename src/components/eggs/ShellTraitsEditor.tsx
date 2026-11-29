import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { shellColors, shellTraitOptions, type ShellCounts, type ShellTrait, type ShellTraits } from '@/lib/eggColors';

interface Props {
  colors: ShellCounts;
  traits: ShellTraits;
  onChange: (next: ShellTraits) => void;
  disabled: boolean;
}

export function ShellTraitsEditor({ colors, traits, onChange, disabled }: Props) {
  const id = useId();
  const [open, setOpen] = useState(() => Object.keys(traits).length > 0);
  // Keep a removed color editable until its observations have also been corrected.
  const groups = shellColors.filter(([shade]) => colors[shade] || traits[shade]);

  function change(shade: string, trait: ShellTrait, value: string) {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 0) return;
    const group = { ...traits[shade] };
    if (n > 0) group[trait] = n;
    else delete group[trait];
    const next = { ...traits };
    if (Object.keys(group).length) next[shade] = group;
    else delete next[shade];
    onChange(next);
  }

  return (
    <section className="rounded-xl border">
      <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-sm font-medium"
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Bloom och spräcklighet
        <ChevronDown aria-hidden="true" className={`h-4 w-4 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} hidden={!open} className="space-y-3 px-3 pb-3">
        <p className="text-sm text-muted-foreground">
          {groups.length ? 'Räkna varje ägg i ett enda fält. Lämna övriga ägg omarkerade.' : 'Ange först hur många ägg du plockade.'}
        </p>
        {groups.map(([shade, label, swatch]) => (
          <fieldset key={shade} disabled={disabled} className="space-y-1">
            <legend className="text-sm font-medium">
              <span aria-hidden="true" className="mr-2 inline-block h-3 w-3 rounded-full border" style={{ backgroundColor: swatch }} />
              {label} · {colors[shade] ?? 0} ägg
            </legend>
            {shellTraitOptions.map(([trait, name]) => (
              <label key={trait} className="flex items-center justify-between gap-2 text-sm">
                {name}
                <input type="number" min="0" step="1" inputMode="numeric" placeholder="0"
                  className="h-10 w-20 rounded-md border bg-background px-2 text-base"
                  value={traits[shade]?.[trait] ?? ''} onChange={e => change(shade, trait, e.target.value)} />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </section>
  );
}
