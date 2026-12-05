import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Checkbox } from '@/components/ui/checkbox';
import { ShieldCheck, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { EGG_SALE_SOURCE } from '@/data/eggSaleContentSources';

/**
 * Ej blockerande checklista som visas i onboardingen för säljsidor.
 * Krysstatusen sparas endast i localStorage – det påverkar inte publiceringen.
 */
export default function LegalReadinessChecklist() {
  const storageKey = 'saljcheck-v1';
  const initial = (() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { return {}; }
  })();
  const [open, setOpen] = useState(true);
  const [state, setState] = useState<Record<string, boolean>>(initial);

  const toggle = (k: string) => {
    setState((s) => {
      const next = { ...s, [k]: !s[k] };
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const items = [
    { key: 'jv', label: 'Platsen där hönsen hålls är registrerad hos Jordbruksverket', source: EGG_SALE_SOURCE.registration },
    { key: 'lst', label: 'Jag har kontrollerat om min livsmedelsverksamhet ska registreras hos länsstyrelsen', source: EGG_SALE_SOURCE.sales },
    { key: 'foder', label: 'Jag har läst foderreglerna: matavfall från hushållskök och restauranger får inte ges till hönsen', source: EGG_SALE_SOURCE.feed },
  ];

  const done = items.filter((i) => state[i.key]).length;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-900 p-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-amber-900 dark:text-amber-100">
          <ShieldCheck className="h-4 w-4" />
          Inför försäljningen <span className="text-xs opacity-70">({done}/{items.length})</span>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-amber-700" /> : <ChevronDown className="h-4 w-4 text-amber-700" />}
      </button>

      {open && (
        <div className="mt-3 space-y-2">
          {items.map((it) => (
            <div key={it.key} className="flex items-start gap-2 text-sm text-amber-900 dark:text-amber-100">
              <Checkbox
                id={`sale-readiness-${it.key}`}
                checked={!!state[it.key]}
                onCheckedChange={() => toggle(it.key)}
                className="mt-0.5"
              />
              <div>
                <label htmlFor={`sale-readiness-${it.key}`} className="cursor-pointer">{it.label}</label>
                <a href={it.source.href} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-xs underline">
                  Läs hos {it.source.publisher}
                </a>
              </div>
            </div>
          ))}
          <p className="text-xs text-amber-800/80 dark:text-amber-100/80 pt-1">
            Dina anteckningar sparas på den här enheten och påverkar inte publiceringen. Läs mer i{' '}
            <Link to="/guider/salja-agg-regler" target="_blank" className="underline inline-flex items-center gap-0.5">
              regelguiden <ExternalLink className="h-3 w-3" />
            </Link>.
          </p>
        </div>
      )}
    </div>
  );
}
