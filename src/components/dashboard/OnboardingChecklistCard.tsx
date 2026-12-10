import { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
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

const STEP_META: Record<AuroraStepKey, { label: string; description: string; cta: string; icon: React.ElementType; href: string }> = {
  flock: {
    label: 'Skapa en flock',
    description: 'Skapa en flock, till exempel “Hönshuset”. Då får allt som händer en tydlig hemvist.',
    cta: 'Skapa flock',
    icon: Users,
    href: '/app/hens?create=flock',
  },
  hens: {
    label: 'Lägg till dina hönor',
    description: 'Ett namn räcker. Bilder, ras och mer kan du fylla i när du känner för det.',
    cta: 'Lägg till höna',
    icon: Bird,
    href: '/app/hens?create=hen',
  },
  egg: {
    label: 'Logga dagens ägg',
    description: 'Skriv hur många ägg du samlat. Välj 0 om du har kontrollerat och det inte blev några.',
    cta: 'Ange antal',
    icon: Egg,
    href: '/app/eggs?log=1',
  },
  feed: {
    label: 'Lägg till foderinköp',
    description: 'Lägg in ett foderinköp så kan Hönsgården börja räkna på ungefärlig kostnad per ägg.',
    cta: 'Lägg in foder',
    icon: Wheat,
    href: '/app/feed',
  },
  insights: {
    label: 'Följ dina första sju dagar',
    description: 'Sju loggade dagar ger en första bild av flocken. Dagarna behöver inte vara i följd.',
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
  const detailsId = useId();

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
  const { doneCount, allDone } = state;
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
        <RotateCcw className="h-4 w-4" />
        <span>Visa kom-igång</span>
      </button>
    );
  }

  const handleDismiss = () => {
    setAuroraDismissed(user?.id, true);
    setDismissed(true);
  };

  return (
    <section className="first-week-journey" aria-label="Kom igång">
      <button
        type="button"
        className="first-week-journey__row"
        onClick={() => setShowJourney((value) => !value)}
        aria-expanded={showJourney}
        aria-controls={detailsId}
      >
        <span className="first-week-journey__badge" aria-label={`${doneCount} av ${state.totalSteps} steg klara`}>
          {doneCount}/{state.totalSteps}
        </span>
        <span className="first-week-journey__copy">
          <span>Kom igång · Nästa steg</span>
          <strong>{nextStep?.label}</strong>
        </span>
        <span className="first-week-journey__expand">
          <span>{showJourney ? 'Dölj steg' : 'Visa steg'}</span>
          {showJourney ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </span>
      </button>
      <div id={detailsId} className="first-week-journey__details" hidden={!showJourney}>
        {nextStep && (
          <div className="first-week-journey__next">
            <p>{nextStep.key === 'insights'
              ? `${loggedDaysCount} av 7 dagar har en registrering. Även dagar med 0 ägg räknas; dagarna behöver inte vara i följd.`
              : nextStep.description}</p>
            <button type="button" className="first-week-journey__cta" onClick={() => navigate(nextStep.href)}>
              {nextStep.cta}<ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
        <ul className="first-week-journey__steps" aria-label="Kom-igång-steg">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <li key={step.key}>
                <button
                  type="button"
                  onClick={() => !step.done && navigate(step.href)}
                  disabled={step.done}
                  className="first-week-journey__step"
                >
                  <span className={`first-week-journey__step-icon${step.done ? ' is-done' : ''}`}>
                    {step.done ? <Check size={15} aria-hidden="true" /> : <Icon size={15} aria-hidden="true" />}
                  </span>
                  <span>{step.label}{step.optional ? ' (valfritt)' : ''}</span>
                  {step.done ? <small>Klart</small> : <ArrowRight size={15} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="first-week-journey__toggle" aria-label="Dölj introduktionen" onClick={handleDismiss}>
          <span>Dölj kom-igång</span><X size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
