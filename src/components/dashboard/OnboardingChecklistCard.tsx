import { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { trackEvent } from '@/lib/analytics';
import {
  claimAuroraCompleted,
  claimAuroraStepCompleted,
  claimAuroraViewed,
  computeAuroraActivateState,
  isAuroraDismissed,
  setAuroraDismissed,
  type AuroraStepKey,
} from '@/lib/auroraActivate';

interface Props {
  hensCount: number;
  eggsCount: number;
  feedRecordsCount: number;
}

const STEP_META: Record<AuroraStepKey, { label: string; href: string }> = {
  flock: { label: 'Skapa flock', href: '/app/hens?create=flock' },
  hens: { label: 'Lägg till höna', href: '/app/hens?create=hen' },
  egg: { label: 'Logga första ägget', href: '/app/eggs?log=1' },
  feed: { label: 'Registrera ett foderinköp', href: '/app/feed' },
  insights: { label: 'Följ värpningen i statistiken', href: '/app/statistics' },
};

export default function OnboardingChecklistCard({ hensCount, eggsCount, feedRecordsCount }: Props) {
  const { user } = useAuth();
  const listId = useId();
  const [dismissed, setDismissed] = useState(() => isAuroraDismissed(user?.id));
  const [showJourney, setShowJourney] = useState(false);

  useEffect(() => {
    setDismissed(isAuroraDismissed(user?.id));
    setShowJourney(false);
  }, [user?.id]);

  const { data: flocks = [], isSuccess: flocksLoaded } = useQuery({
    queryKey: ['flocks'],
    queryFn: () => api.getFlocks(),
    staleTime: 60_000,
  });

  const state = useMemo(
    () =>
      computeAuroraActivateState({
        flocksCount: flocks.length,
        hensCount,
        eggsCount,
        feedRecordsCount,
      }),
    [flocks.length, hensCount, eggsCount, feedRecordsCount],
  );

  const { doneCount, allDone, steps, nextStepKey } = state;
  const nextStep = nextStepKey && STEP_META[nextStepKey];

  // Analytics: viewed en gång per användare, steg/klart deduplicerat per användare.
  useEffect(() => {
    if (!user?.id || !flocksLoaded) return;
    if (!dismissed && claimAuroraViewed(user.id)) trackEvent('Onboarding Viewed');
    for (const s of state.steps) {
      if (s.done && claimAuroraStepCompleted(user.id, s.key)) {
        const analyticsStep = {
          flock: 'flock_created',
          hens: 'first_hen',
          egg: 'first_egg',
          feed: 'feed_recorded',
          insights: 'insights_ready',
        } as const;
        trackEvent('Onboarding Step Completed', { step: analyticsStep[s.key] });
      }
    }
    if (state.allDone && claimAuroraCompleted(user.id)) {
      trackEvent('Onboarding Completed');
    }
  }, [user?.id, state, flocksLoaded, dismissed]);

  if (dismissed) {
    return (
      <button
        type="button"
        onClick={() => {
          setAuroraDismissed(user?.id, false);
          setDismissed(false);
          setShowJourney(true);
        }}
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground underline underline-offset-4"
      >
        Visa introduktionen
      </button>
    );
  }

  if (!flocksLoaded) return null;

  return (
    <section className="border-y border-border text-foreground">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setShowJourney(!showJourney)}
            aria-expanded={showJourney}
            aria-controls={listId}
            className="flex min-h-12 w-full items-center gap-2 py-2 text-left text-base"
          >
            <span className="flex-1">{allDone ? 'Introduktion klar' : 'Kom igång'}</span>
            <span className="font-sans text-sm tabular-nums text-muted-foreground">{doneCount} av {steps.length}</span>
            <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 ${showJourney ? 'rotate-180' : ''}`} />
          </button>
        </h2>
        {(!allDone || showJourney) && (
          <button
            type="button"
            aria-label="Dölj introduktionen"
            className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground"
            onClick={() => {
              setAuroraDismissed(user?.id, true);
              setDismissed(true);
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {!showJourney && nextStep && (
        <div className="pb-2">
          <Link to={nextStep.href} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4">
            {nextStep.label} <ChevronRight size={15} aria-hidden="true" />
          </Link>
          {nextStepKey === 'insights' && (
            <p className="pb-1 text-sm text-muted-foreground">{eggsCount} av 7 äggregistreringar gjorda.</p>
          )}
        </div>
      )}
      <div id={listId} hidden={!showJourney}>
        {showJourney && (
          <ul className="divide-y divide-border border-t border-border text-sm">
            {steps.map(({ key, done }) => {
              const { label, href } = STEP_META[key];
              return (
                <li key={key}>
                  {done ? (
                    <span className="flex min-h-11 items-center gap-2 py-2 text-muted-foreground">
                      <Check size={15} aria-hidden="true" /><span className="sr-only">Klart. </span>{label}
                    </span>
                  ) : (
                    <Link to={href} className="flex min-h-11 items-center justify-between gap-2 py-2 font-medium hover:underline">
                      {label} <ChevronRight size={15} aria-hidden="true" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
