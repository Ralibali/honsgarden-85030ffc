import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2, X } from 'lucide-react';
import type { YearRecap } from '@/lib/yearRecap';
import { trackEvent } from '@/lib/analytics';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';
import { useAuth } from '@/hooks/useAuth';

const DISMISS_KEY = 'hg_year_recap_dismissed_v1';

/** Vägen från Idag till Mitt hönsår runt årsskiftet. Bilden och delningen finns i rapporten. */
export default function YearRecapCard({ recap }: { recap: YearRecap }) {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(() => readScoped(user?.id, DISMISS_KEY) === String(recap.year));

  useEffect(() => {
    if (!dismissed) trackEvent('Year Recap Card Shown');
  }, [dismissed]);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    writeScoped(user?.id, DISMISS_KEY, String(recap.year));
  };

  return (
    <section className="today-v3__panel" aria-labelledby="year-recap-heading" data-testid="year-recap">
      <div className="today-v3__section-heading">
        <h2 id="year-recap-heading">Mitt hönsår {recap.year}</h2>
        <button type="button" onClick={dismiss} aria-label="Dölj Mitt hönsår" className="!p-2">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-baseline gap-2 whitespace-nowrap">
          <strong className="font-serif text-4xl leading-none text-foreground">{recap.totalEggs.toLocaleString('sv-SE')}</strong>
          <span className="text-sm text-muted-foreground">ägg</span>
        </p>
        <Link
          to="/app/year-report"
          onClick={() => trackEvent('Year Recap Card Clicked')}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[.98]"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Se och dela
        </Link>
      </div>
    </section>
  );
}
