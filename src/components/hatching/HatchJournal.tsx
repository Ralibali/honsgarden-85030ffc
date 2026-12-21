import { useId, useState } from 'react';
import { Bird, ChevronDown, Egg } from 'lucide-react';
import { cn } from '@/lib/utils';
import { todayInTz } from '@/lib/datetime';
import { currentWeek, type Batch } from './journal';
import { EggMap } from './EggMap';
import { Brooder } from './Brooder';

export default function HatchJournal({ batch, readOnly = false }: { batch: Batch; readOnly?: boolean }) {
  const [expanded, setExpanded] = useState<'eggs' | 'box' | null>(null);
  const panelId = useId();
  const today = todayInTz('Europe/Stockholm');
  const week = batch.outcome_date && batch.hatched_count > 0 ? currentWeek(batch.outcome_date, today) : 0;
  const closed = Boolean(batch.outcome_date) || batch.status !== 'incubating';
  return (
    <div className="mt-4 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        {(['box', 'eggs'] as const).map((mode) => {
          if (mode === 'box' && !week) return null;
          const active = expanded === mode;
          return (
            <button
              type="button"
              key={mode}
              aria-expanded={active}
              aria-controls={panelId}
              onClick={() => setExpanded(active ? null : mode)}
              className={cn(
                'inline-flex min-h-11 flex-auto items-center gap-2 rounded-xl border px-3 text-sm font-medium hover:border-primary focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'border-primary/50 bg-primary/10' : 'bg-background/60'
              )}
            >
              {mode === 'box' ? <Bird className="size-4" /> : <Egg className="size-4" />}
              {mode === 'box' ? 'Kycklingbox' : 'Äggkarta'}
              {mode === 'box' && week <= 52 && (
                <span className="text-xs text-muted-foreground">Vecka {week}</span>
              )}
              <ChevronDown className={cn('ml-auto size-4', active && 'rotate-180')} />
            </button>
          );
        })}
      </div>
      <div id={panelId} hidden={!expanded}>
        {expanded === 'eggs' && (
          <EggMap key={batch.id} batch={batch} today={today} readOnly={readOnly} closed={closed} />
        )}
        {expanded === 'box' && week > 0 && (
          <Brooder key={batch.id} batch={batch} week={week} readOnly={readOnly} />
        )}
      </div>
    </div>
  );
}
