import { useId, useState } from 'react';
import { shellColors, colorTotal, type ShellCounts } from '@/lib/eggColors';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ShellEgg } from './ShellEgg';
import { ShellCountField } from './ShellCountField';

export function HenShellSelect({ value, onChange }: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="col-span-full space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">Vanlig äggfärg</label>
      <Select value={value || 'none'} onValueChange={shade => onChange(shade === 'none' ? '' : shade)}>
        <SelectTrigger id={id} className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
        <SelectContent className="max-h-[min(24rem,var(--radix-select-content-available-height))]">
          <SelectItem value="none" textValue="Ingen angiven">
            <span className="inline-flex items-center gap-2"><ShellEgg shade="unknown" size={24} /> Ingen angiven</span>
          </SelectItem>
          {shellColors.filter(([shade]) => shade !== 'unknown').map(([shade, label]) => (
            <SelectItem key={shade} value={shade} textValue={label} className="min-h-11">
              <span className="inline-flex items-center gap-2"><ShellEgg shade={shade} size={24} /> {label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ShellCountsEditor({ counts, onChange, disabled, distribute = false }: {
  distribute?: boolean;
  counts: ShellCounts;
  onChange: (next: ShellCounts) => void;
  disabled: boolean;
}) {
  const [allocateRemaining, setAllocateRemaining] = useState(distribute);

  function change(shade: string, n: number) {
    const next = { ...counts };
    if (n) next[shade] = n;
    else delete next[shade];
    if (shade === 'unknown') setAllocateRemaining(false);
    else if (allocateRemaining && counts.unknown && n > (counts[shade] ?? 0)) {
      const remaining = Math.max(0, counts.unknown - n + (counts[shade] ?? 0));
      if (remaining) next.unknown = remaining;
      else delete next.unknown;
    }
    onChange(next);
  }

  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="font-medium">Antal ägg per färg</legend>
      {allocateRemaining && !!counts.unknown && (
        <p className="text-xs text-muted-foreground">{counts.unknown} ägg återstår att färgbestämma.</p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shellColors.map(([shade, label]) => (
          <ShellCountField key={shade} shade={shade} label={label} value={counts[shade] ?? 0}
            canAdd={(counts[shade] ?? 0) < 99999} onChange={n => change(shade, n)} />
        ))}
      </div>
      <p aria-live="polite" className="font-medium">Totalt {colorTotal(counts)} ägg</p>
    </fieldset>
  );
}
