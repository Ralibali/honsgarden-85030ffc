import { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Progress } from '@/components/ui/progress';
import {
  Check,
  ArrowRight,
  X,
  Users,
  Bird,
  Egg,
  Wheat,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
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
  loggedDaysCount: number;
  feedRecordsCount: number;
}

const STEP_META: Record<AuroraStepKey, { label: string; description?: string; cta: string; icon: React.ElementType; href: string }> = {
  flock: {
    label: 'Skapa flock',
    cta: 'Skapa flock',
    icon: Users,
    href: '/app/hens?create=flock',
  },
  hens: {
    label: 'Lägg till höna',
    description: 'Ett namn räcker. Bilder och ras kan du lägga till senare.',
    cta: 'Lägg till höna',
    icon: Bird,
    href: '/app/hens?create=hen',
  },
  egg: {
    label: 'Registrera första dagen',
    description: 'Välj 0 ägg om du har kontrollerat och det inte blev några.',
    cta: 'Registrera dagen',
    icon: Egg,
    href: '/app/eggs',
  },
  feed: {
    label: 'Lägg in foder',
    description: 'Ger underlag för ungefärlig kostnad per ägg.',
    cta: 'Lägg in foder',
    icon: Wheat,
    href: '/app/feed',
  },
  insights: {
    label: 'Registrera sju dagar',
    description: 'Även 0 ägg räknas; dagarna behöver inte vara i följd.',
    cta: 'Se dina registreringar',
    icon: Sparkles,
    href: '/app/eggs',
  },
};

export default function OnboardingChecklistCard({ hensCount, loggedDaysCount, feedRecordsCount }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(() => isAuroraDismissed(user?.id));
  const [showJourney, setShowJourney] = useState(false);
  const checklistId = useId();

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
        loggedDaysCount,
        feedRecordsCount,
      }),
    [flocks.length, hensCount, loggedDaysCount, feedRecordsCount],
  );

  const steps = useMemo(
    () => state.steps.map((s) => ({ ...s, ...STEP_META[s.key] })),
    [state],
  );
  const { doneCount, allDone, progress } = state;
  const nextStep = steps.find((s) => s.key === state.nextStepKey) ?? null;

  // Analytics: viewed en gång per användare, steg/klart deduplicerat per användare.
  useEffect(() => {
    if (!user?.id || !flocksLoaded) return;
    if (!dismissed && !state.allDone && claimAuroraViewed(user.id)) trackEvent('Onboarding Viewed');
    for (const s of state.steps) {
      if (s.done && claimAuroraStepCompleted(user.id, s.key)) {
        const analyticsStep = {
          flock: 'flock_created',
          hens: 'first_hen',
          egg: 'first_log_day',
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

  // Låt hela resan avgöra synligheten. Foder är frivilligt och blockerar inte.
  if (!flocksLoaded || allDone) return null;

  if (dismissed) {
    return (
      <button
        type="button"
        onClick={() => {
          setAuroraDismissed(user?.id, false);
          setDismissed(false);
        }}
        className="first-week-journey__toggle"
        aria-label="Visa kom-igång-guiden igen"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>Visa kom-igång</span>
      </button>
    );
  }

  const handleDismiss = () => {
    setAuroraDismissed(user?.id, true);
    setDismissed(true);
    setShowJourney(false);
  };

  return (
    <section className="first-week-journey rounded-xl border bg-card p-4" aria-labelledby={`${checklistId}-heading`}>
      <div className="flex items-center gap-3">
        <h2 id={`${checklistId}-heading`} className="shrink-0 text-base font-semibold">Kom igång</h2>
        <Progress value={progress} className="h-1.5 flex-1" aria-label="Kom-igång-framsteg"
          aria-valuenow={progress} aria-valuetext={`${doneCount} av ${state.totalSteps} steg klara`} />
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{doneCount} av {state.totalSteps}</span>
        <button type="button" aria-label="Dölj introduktionen" onClick={handleDismiss}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        {nextStep && (
          <button type="button" onClick={() => navigate(nextStep.href)} className="first-week-journey__cta min-h-11">
            {nextStep.cta}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={() => setShowJourney(value => !value)} aria-expanded={showJourney}
          aria-controls={checklistId} className="inline-flex min-h-11 items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          {showJourney ? 'Dölj alla steg' : 'Visa alla steg'}
          {showJourney ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      {nextStep?.description && (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {nextStep.key === 'insights' && `${loggedDaysCount} av 7 dagar registrerade. `}{nextStep.description}
        </p>
      )}

      {showJourney && (
        <ul id={checklistId} className="first-week-journey__steps mt-2 border-t pt-2" aria-label="Kom-igång-steg">
          {steps.map(step => {
            const Icon = step.icon;
            return (
              <li key={step.key}>
                <button type="button" onClick={() => !step.done && navigate(step.href)} disabled={step.done}
                  className="first-week-journey__step">
                  <span className={`first-week-journey__step-icon ${step.done ? 'is-done' : ''}`} aria-hidden="true">
                    {step.done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${step.done ? 'text-muted-foreground' : 'text-foreground font-medium'}`}>
                      {step.label}{step.optional ? ' (valfritt)' : ''}
                    </span>
                    {step.optional && !step.done && <span className="block text-xs text-muted-foreground">{step.description}</span>}
                  </span>
                  {step.done
                    ? <span className="text-[11px] text-primary/70">klart</span>
                    : <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
