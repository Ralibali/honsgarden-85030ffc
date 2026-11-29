import { useId } from 'react';
import { Check, Plus } from 'lucide-react';
import { shellColorLabel, type ShellTrait } from '@/lib/eggColors';
import { cn } from '@/lib/utils';
import { ShellEgg } from './ShellEgg';

interface Props {
  shade: string;
  trait?: ShellTrait;
  label: string;
  value: number;
  canAdd: boolean;
  onChange: (count: number) => void;
}

export function ShellCountField({ shade, trait, label, value, canAdd, onChange }: Props) {
  const id = useId();
  const selected = value > 0;
  return (
    <div className={cn(
      'min-w-0 rounded-xl border px-2 py-1',
      selected ? 'border-primary/60 bg-primary/5' : 'border-border',
      trait && 'flex items-center justify-between gap-2'
    )}>
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button" disabled={!canAdd} onClick={() => onChange(value + 1)}
          aria-label={trait ? `Markera ett ägg · ${shellColorLabel(shade)} · ${label}` : `Lägg till ett ägg · ${label}`}
          className="relative grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default"
        >
          <ShellEgg shade={shade} trait={trait} size={34} />
          <span aria-hidden="true" className={cn(
            'absolute bottom-1 right-0.5 grid h-4 w-4 place-items-center rounded-full border border-background',
            canAdd ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
          )}>
            <Plus size={11} strokeWidth={2.5} />
          </span>
        </button>
        <label htmlFor={id} className="min-w-0 text-sm font-medium leading-tight">{label}</label>
      </div>
      <div className={cn('relative', trait ? 'w-[4.5rem] shrink-0' : 'mb-1 mt-1')}>
        <input
          id={id} type="number" min="0" max={trait ? undefined : 99999} step="1" inputMode="numeric"
          value={value || ''} placeholder="0"
          className="h-11 w-full rounded-md border bg-background pl-2 pr-6 text-base tabular-nums"
          onChange={event => {
            const n = Number(event.target.value);
            if (Number.isSafeInteger(n) && n >= 0 && (trait || n <= 99999)) onChange(n);
          }}
        />
        {selected && <Check aria-hidden="true" size={14} strokeWidth={2.6}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-primary" />}
      </div>
    </div>
  );
}
