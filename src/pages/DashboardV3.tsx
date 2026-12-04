import CoopDoor from '@/components/dashboard/CoopDoor';
import { resolveWeatherLocation, type WeatherSettings } from '@/lib/weatherLocation';
import { withRequestTimeout } from '@/lib/requestTimeout';
import QueryNotice from '@/components/QueryNotice';
import { isActiveHen } from '@/lib/farmMetrics';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bird,
  CalendarCheck,
  ChevronRight,
  Egg,
  Thermometer,
} from 'lucide-react';
import { api } from '@/lib/api';
import { localCalendarDate } from '@/lib/datetime';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import QuickEggLogCard from '@/components/dashboard/QuickEggLogCard';
import HenRaceCard from '@/components/dashboard/HenRaceCard';
import OnboardingChecklistCard from '@/components/dashboard/OnboardingChecklistCard';
import StreakRescueCard from '@/components/dashboard/StreakRescueCard';
import TrialExpiryBanner from '@/components/TrialExpiryBanner';
import DiaryCard from '@/components/diary/DiaryCard';
import FarmPulseCard from '@/components/dashboard/FarmPulseCard';
import TodayChoresInline from '@/components/dashboard/TodayChoresInline';
import WeekEggTotals from '@/components/dashboard/WeekEggTotals';
import WeekRingCard from '@/components/dashboard/WeekRingCard';
import MonthRecapCard from '@/components/dashboard/MonthRecapCard';
import WeekInsightLine from '@/components/dashboard/WeekInsightLine';
import { computeMonthRecap, isRecapWindow } from '@/lib/monthRecap';
import { buildPremiumInsights } from '@/lib/premiumInsights';
import { hasCapability } from '@/lib/entitlements';
import { computeLogStreak, computeWeekProgress } from '@/lib/logStreak';
import { buildFarmPulse, computeMonthPace } from '@/lib/farmPulse';
import { useFeedWeighing } from '@/hooks/useFeedWeighing';
import { computeFeedForecast } from '@/lib/feedForecast';
import { getSeasonalMode, trackSeasonalModeIfChanged } from '@/lib/seasonalMode';
import { fetchReminders, isOpenReminder, REMINDERS_QUERY_KEY, type ReminderLike } from '@/lib/reminderSchedule';

type WeatherSnapshot = {
  temperature: number;
  place: string;
};

function formatDate(date: Date) {
  const value = new Intl.DateTimeFormat('sv-SE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

async function fetchLocalWeather(settings?: WeatherSettings | null): Promise<WeatherSnapshot | null> {
  const { lat, lon, city } = await resolveWeatherLocation(settings);
  return withRequestTimeout(async (signal) => {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m&timezone=auto&forecast_days=1`, { signal });
    if (!response.ok) return null;
    const json = await response.json();
    const temperature = Number(json?.current?.temperature_2m);
    return Number.isFinite(temperature) ? { temperature, place: city } : null;
  });
}

export default function DashboardV3({ demo = false }: { demo?: boolean }) {
  usePageTitle('Idag');
  const { user } = useAuth();
  const [now, setNow] = useState(() => new Date());

  const { data: eggs = [], isPending: eggsLoading, isError: eggsError, refetch: reloadEggs } = useQuery({
    queryKey: ['eggs'],
    queryFn: () => api.getEggs(),
  });
  const { data: hens = [], isPending: hensLoading, isError: hensError, refetch: reloadHens } = useQuery({
    queryKey: ['hens'],
    queryFn: () => api.getHens(),
  });
  const { data: chores = [], isPending: choresLoading, isError: choresError, refetch: reloadChores } = useQuery({
    queryKey: ['daily-chores'],
    queryFn: () => api.getDailyChores(),
  });
  const { data: feedRecords = [] } = useQuery({
    queryKey: ['feed-records'],
    queryFn: () => api.getFeedRecords(),
  });
  const { data: hatchings = [] } = useQuery({
    queryKey: ['hatchings'],
    queryFn: () => api.getHatchings(),
    staleTime: 60_000,
  });
  const { data: reminders = [] } = useQuery({
    queryKey: REMINDERS_QUERY_KEY,
    queryFn: () => fetchReminders<ReminderLike>(),
    enabled: !demo,
    staleTime: 60_000,
  });
  const settingsQuery = useQuery({ queryKey: ['coop-settings'], queryFn: () => api.getCoopSettings(), enabled: !demo });
  const { data: weather } = useQuery({
    queryKey: ['dashboard-local-weather', user?.id, settingsQuery.data?.city, settingsQuery.data?.postal_code],
    queryFn: () => fetchLocalWeather(settingsQuery.data),
    enabled: !demo && settingsQuery.isSuccess,
    staleTime: 20 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = localCalendarDate(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = localCalendarDate(yesterday, Intl.DateTimeFormat().resolvedOptions().timeZone);

  const todayRows = eggs.filter((egg) => egg.date === todayKey).map((egg) => egg.id);
  const lastCheck = eggs.filter(e=>e.date===todayKey).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0];
  const checkedBy = lastCheck?.user_id === user?.id ? 'Du' : 'En gårdsmedlem';
  const todayEggs = eggs
    .filter((egg) => egg.date === todayKey)
    .reduce((sum, egg) => sum + (egg.count || 0), 0);
  const yesterdayEggs = eggs
    .filter((egg) => egg.date === yesterdayKey)
    .reduce((sum, egg) => sum + (egg.count || 0), 0);

  const flockHens = useMemo(() => hens.filter(isActiveHen), [hens]);
  const activeHens = flockHens.length;
  const todayByHen = useMemo(() => {
    const byHen: Record<string, number> = {};
    for (const egg of eggs) {
      if (egg.date === todayKey && egg.hen_id) byHen[egg.hen_id] = (byHen[egg.hen_id] ?? 0) + (egg.count || 0);
    }
    return byHen;
  }, [eggs, todayKey]);
  const completedChores = chores.filter((chore) => chore.completed);
  const pendingChores = chores.length - completedChores.length;
  const streakInfo = useMemo(() => computeLogStreak(eggs, todayKey), [eggs, todayKey]);
  const streak = streakInfo.current;
  const loggedToday = streakInfo.loggedToday;
  const weekProgress = useMemo(() => computeWeekProgress(eggs, todayKey), [eggs, todayKey]);
  const showStreakRescue = hens.length > 0 && eggs.length > 0 && streak > 0 && !loggedToday;
  const season = getSeasonalMode(now);
  const weighing = useFeedWeighing(user?.id, !demo);
  const feedForecast = useMemo(() => computeFeedForecast(feedRecords, eggs, todayKey, demo ? null : weighing.data), [feedRecords, eggs, todayKey, weighing.data, demo]);
  const openReminders = useMemo(() => reminders.filter((r) => isOpenReminder(r.status)), [reminders]);
  const pulseItems = useMemo(() => buildFarmPulse({
    todayIso: todayKey,
    season,
    reminders: openReminders,
    feed: feedForecast,
    hatchings,
    eggs,
  }), [todayKey, season, openReminders, feedForecast, hatchings, eggs]);
  const monthPace = useMemo(() => computeMonthPace(eggs, todayKey), [eggs, todayKey]);
  const isPlusUser = user?.subscription_status === 'premium';
  const canSeeInsights = isPlusUser || hasCapability(user?.premium_type ?? null, 'advanced_analytics');
  const canDownloadReports = isPlusUser || hasCapability(user?.premium_type ?? null, 'reports');
  // Insikterna räknas för alla: Plus ser dem, gratis ser vilken sorts insikt som väntar.
  const weekInsights = useMemo(
    () => buildPremiumInsights(eggs, hens, feedRecords.map((f) => ({ date: f.date, cost_sek: f.cost })), todayKey),
    [eggs, hens, feedRecords, todayKey],
  );
  const monthRecap = useMemo(
    () => (isRecapWindow(todayKey) ? computeMonthRecap(eggs, hens, todayKey) : null),
    [eggs, hens, todayKey],
  );
  const seasonKey = `${season}-${season === 'winter' && now.getMonth() <= 2 ? now.getFullYear() - 1 : now.getFullYear()}`;

  useEffect(() => {
    if (!demo) trackSeasonalModeIfChanged(season);
  }, [demo, season]);
  if (eggsError || hensError || choresError) return <QueryNotice title="Kunde inte läsa dagens översikt" onRetry={() => { void reloadEggs(); void reloadHens(); void reloadChores(); }} />;
  if (eggsLoading || hensLoading || choresLoading) return <QueryNotice loading title="Hämtar din hönsgård…" />;

  const coopName = settingsQuery.data?.coop_name?.trim() || (demo ? 'Lillgården' : 'Min hönsgård');
  const checkTime = lastCheck?.created_at && new Date(lastCheck.created_at).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  const pulse = <FarmPulseCard items={pulseItems} reminders={openReminders} seasonKey={seasonKey} />;
  const needsAttention = pulseItems.some((item) => item.tone === 'urgent' || item.tone === 'heads-up');
  const onboarding = <OnboardingChecklistCard hensCount={hens.length} eggsCount={eggs.length} feedRecordsCount={feedRecords.length} />;
  const yesterdayWasLogged = eggs.some((egg) => egg.date === yesterdayKey);

  return (
    <div className="today-v3 mx-auto" aria-labelledby="today-heading">
      <TrialExpiryBanner />

      <header className="farm-masthead">
        <div>
          <time dateTime={todayKey}>{formatDate(now)}</time>
          <h1 id="today-heading">{coopName}</h1>
        </div>
        {weather && (
          <p className="farm-weather">
            <Thermometer size={17} aria-hidden="true" />
            <span>{Math.round(weather.temperature)} °C <span>· {weather.place}</span></span>
          </p>
        )}
      </header>

      <div className="farm-columns">
        <div className="farm-column">
          <section id="quick-egg-log" className="scroll-mt-20" aria-label="Logga dagens ägg">
            <QuickEggLogCard
              todayEggs={todayEggs}
              todayEggRowIds={todayRows}
              loggedToday={loggedToday}
              allowZeroDay={activeHens > 0}
              hens={flockHens}
              todayByHen={todayByHen}
              yesterdayEggs={yesterdayEggs}
              streak={streak}
            />
          </section>

          {needsAttention && pulse}
          {hens.length === 0 && onboarding}

          <section aria-labelledby="farm-today-heading">
            <div className="today-v3__section-heading">
              <h2 id="farm-today-heading">Dagens gårdsrunda</h2>
            </div>
            <div className="today-v3__journal-lines">
              <Link className="today-v3__journal-line" to={loggedToday ? '/app/eggs' : '/app/eggs?log=1'}>
                <Egg size={19} aria-hidden="true" />
                <span className="today-v3__line-copy">
                  <strong>{loggedToday ? `Redena kontrollerade · ${todayEggs} ägg` : 'Kontrollera redena'}</strong>
                  <small>{loggedToday && checkTime ? `${checkedBy} kl. ${checkTime}` : yesterdayWasLogged ? `${yesterdayEggs} ägg i går` : 'Ingen registrering i går'}</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link className="today-v3__journal-line" to="/app/hens">
                <Bird size={19} aria-hidden="true" />
                <span className="today-v3__line-copy">
                  <strong>Flocken</strong>
                  <small>{activeHens === 1 ? '1 aktiv höna' : `${activeHens} aktiva hönor`}</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link className="today-v3__journal-line" to="/app/tasks">
                <CalendarCheck size={19} aria-hidden="true" />
                <span className="today-v3__line-copy">
                  <strong>Dagens sysslor</strong>
                  <small>{chores.length === 0 ? 'Inga sysslor planerade' : `${pendingChores} av ${chores.length} kvar`}</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <TodayChoresInline chores={chores} />
            {completedChores.length > 0 && (
              <details className="farm-completed">
                <summary>Avklarade sysslor ({completedChores.length})</summary>
                <ul>{completedChores.map((chore) => (
                  <li key={chore.id}>
                    {chore.title} · {chore.completedBy || 'Gårdsmedlem'} {chore.completedAt && new Date(chore.completedAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}
                  </li>
                ))}</ul>
              </details>
            )}
            {!demo && <div className="mt-4"><CoopDoor /></div>}
          </section>

          {!needsAttention && pulse}
          <DiaryCard demo={demo} />
          <Link className="farm-agda-link" to="/app/agda">Fråga Agda <ChevronRight size={16} aria-hidden="true" /></Link>
        </div>

        <div className="farm-column farm-column--overview">
          {eggs.length > 0 && (
            <section aria-labelledby="week-heading">
              <div className="today-v3__section-heading">
                <h2 id="week-heading">Senaste sju dagarna</h2>
                <Link to="/app/statistics">Statistik <ChevronRight size={16} aria-hidden="true" /></Link>
              </div>
              <WeekEggTotals eggs={eggs} today={todayKey} />
              {monthPace && monthPace.soFar > 0 && (
                <p className="mt-3 text-sm text-muted-foreground" data-testid="month-pace">
                  {monthPace.monthLabel.charAt(0).toUpperCase() + monthPace.monthLabel.slice(1)} · {monthPace.soFar} ägg hittills
                  {monthPace.projected !== null && monthPace.projected > monthPace.soFar ? ` · prognos ca ${monthPace.projected}` : ''}
                </p>
              )}
              <WeekInsightLine insights={weekInsights} isPlus={canSeeInsights} demo={demo} />
            </section>
          )}
          {weekProgress && activeHens > 0 && eggs.length > 0 && (
            <WeekRingCard week={weekProgress} streak={streak} winter={season === 'winter'} demo={demo} />
          )}
          {showStreakRescue && (
            <StreakRescueCard streak={streak} todayEggs={todayEggs} loggedToday={loggedToday} />
          )}
          <HenRaceCard eggs={eggs} hens={hens} />
          {monthRecap && (
            <MonthRecapCard recap={monthRecap} eggs={eggs} hens={hens} isPlus={canDownloadReports} demo={demo} />
          )}
          {hens.length > 0 && onboarding}
        </div>
      </div>
    </div>
  );
}
