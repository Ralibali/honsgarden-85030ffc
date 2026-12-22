import CoopDoor from '@/components/dashboard/CoopDoor';
import { resolveWeatherLocation, type WeatherSettings } from '@/lib/weatherLocation';
import { withRequestTimeout } from '@/lib/requestTimeout';
import QueryNotice from '@/components/QueryNotice';
import { isActiveHen } from '@/lib/farmMetrics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bird, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, MessageCircle, Sun, ThermometerSun } from 'lucide-react';
import { api } from '@/lib/api';
import { localCalendarDate } from '@/lib/datetime';
import { buildDashboardWeek, ownTodayEggIds } from '@/lib/dashboardSummary';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import QuickEggLogCard from '@/components/dashboard/QuickEggLogCard';
import HenRaceCard from '@/components/dashboard/HenRaceCard';
import OnboardingChecklistCard from '@/components/dashboard/OnboardingChecklistCard';
import TrialExpiryBanner from '@/components/TrialExpiryBanner';
import DiaryCard from '@/components/diary/DiaryCard';
import FarmPulseCard from '@/components/dashboard/FarmPulseCard';
import TodayChoresInline from '@/components/dashboard/TodayChoresInline';
import WeekRingCard from '@/components/dashboard/WeekRingCard';
import MonthRecapCard from '@/components/dashboard/MonthRecapCard';
import MonthRecapShare from '@/components/dashboard/MonthRecapShare';
import WeekInsightLine from '@/components/dashboard/WeekInsightLine';
import { computeMonthRecap, isRecapWindow } from '@/lib/monthRecap';
import { buildPremiumInsights } from '@/lib/premiumInsights';
import { hasCapability } from '@/lib/entitlements';
import { computeLogStreak, computeWeekProgress, loggedDaySet } from '@/lib/logStreak';
import { buildFarmPulse, computeMonthPace } from '@/lib/farmPulse';
import { useFeedWeighing } from '@/hooks/useFeedWeighing';
import { computeFeedForecast } from '@/lib/feedForecast';
import { getSeasonalMode, trackSeasonalModeIfChanged } from '@/lib/seasonalMode';
import { fetchReminders, isOpenReminder, REMINDERS_QUERY_KEY, type ReminderLike } from '@/lib/reminderSchedule';

type WeatherSnapshot = {
  temperature: number;
  code: number;
};

const EMPTY_EGGS: Awaited<ReturnType<typeof api.getEggs>> = [];
const EMPTY_HENS: Awaited<ReturnType<typeof api.getHens>> = [];
const EMPTY_CHORES: Awaited<ReturnType<typeof api.getDailyChores>> = [];
const EMPTY_FEED: Awaited<ReturnType<typeof api.getFeedRecords>> = [];

function getGreeting(date: Date) {
  const hour = date.getHours();
  if (hour < 5 || hour >= 22) return 'God natt';
  if (hour < 10) return 'God morgon';
  if (hour < 12) return 'God förmiddag';
  if (hour < 17) return 'God eftermiddag';
  return 'God kväll';
}

function formatDate(date: Date) {
  const value = new Intl.DateTimeFormat('sv-SE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

async function fetchLocalWeather(settings?: WeatherSettings | null): Promise<WeatherSnapshot | null> {
  const { lat, lon } = await resolveWeatherLocation(settings);
  return withRequestTimeout(async (signal) => {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weathercode&timezone=auto&forecast_days=1`, { signal });
    if (!response.ok) return null;
    const json = await response.json();
    const temperature = Number(json?.current?.temperature_2m);
    const code = Number(json?.current?.weathercode ?? 0);
    return Number.isFinite(temperature) ? { temperature, code } : null;
  });
}

function weatherIcon(code: number) {
  if (code === 0) return Sun;
  if (code <= 3) return CloudSun;
  if (code <= 48) return CloudFog;
  if (code <= 67) return CloudRain;
  if (code <= 77) return CloudSnow;
  if (code <= 82) return CloudRain;
  return CloudLightning;
}

function CachedDataNotice({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <p>{title}</p>
      <button type="button" className="min-h-11 underline underline-offset-4" onClick={onRetry}>Försök igen</button>
    </div>
  );
}

export default function DashboardV3({ demo = false }: { demo?: boolean }) {
  usePageTitle('Idag');
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [now, setNow] = useState(() => new Date());

  const { data: eggData, isPending: eggsLoading, isError: eggsError, refetch: reloadEggs } = useQuery({
    queryKey: ['eggs'],
    queryFn: () => api.getEggs(),
  });
  const { data: henData, isPending: hensLoading, isError: hensError, refetch: reloadHens } = useQuery({
    queryKey: ['hens'],
    queryFn: () => api.getHens(),
  });
  const { data: choreData, isPending: choresLoading, isError: choresError, refetch: reloadChores } = useQuery({
    queryKey: ['daily-chores'],
    queryFn: () => api.getDailyChores(),
  });
  const { data: feedData } = useQuery({
    queryKey: ['feed-records'],
    queryFn: () => api.getFeedRecords(),
  });
  // An empty, successfully loaded list is meaningful. Missing data is unknown,
  // and a failed refresh must not replace useful cached data with invented zeroes.
  const hasEggData = eggData !== undefined;
  const hasHenData = henData !== undefined;
  const hasChoreData = choreData !== undefined;
  const hasFeedData = feedData !== undefined;
  const eggs = eggData ?? EMPTY_EGGS;
  const hens = henData ?? EMPTY_HENS;
  const chores = choreData ?? EMPTY_CHORES;
  const feedRecords = feedData ?? EMPTY_FEED;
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
  const { data: weather, isLoading: weatherLoading } = useQuery({
    queryKey: ['dashboard-local-weather', user?.id, settingsQuery.data?.city, settingsQuery.data?.postal_code],
    queryFn: () => fetchLocalWeather(settingsQuery.data),
    enabled: !demo && settingsQuery.isSuccess,
    staleTime: 20 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    let midnightTimer: number;
    const refresh = () => setNow(new Date());
    const scheduleMidnight = () => {
      const current = new Date();
      const nextDay = new Date(current);
      nextDay.setHours(24, 0, 0, 20);
      midnightTimer = window.setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, nextDay.getTime() - current.getTime());
    };
    const resume = () => {
      if (document.visibilityState === 'hidden') return;
      refresh();
      window.clearTimeout(midnightTimer);
      scheduleMidnight();
    };
    const timer = window.setInterval(refresh, 60_000);
    scheduleMidnight();
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(midnightTimer);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);

  const firstName = useMemo(() => {
    const name = user?.name || user?.email?.split('@')[0] || '';
    return String(name).trim().split(/\s+/)[0] || '';
  }, [user]);

  const todayKey = localCalendarDate(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = localCalendarDate(yesterday, Intl.DateTimeFormat().resolvedOptions().timeZone);

  const todayRows = ownTodayEggIds(eggs, todayKey, user?.id);
  const todayEggEntries = useMemo(() => eggs.filter(egg => egg.date === todayKey)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id)), [eggs, todayKey]);
  const previousDate = useRef(todayKey);
  useEffect(() => {
    if (previousDate.current === todayKey) return;
    previousDate.current = todayKey;
    void queryClient.invalidateQueries({ queryKey: ['daily-chores'] });
    void queryClient.invalidateQueries({ queryKey: ['eggs'] });
    void queryClient.invalidateQueries({ queryKey: REMINDERS_QUERY_KEY });
  }, [todayKey, queryClient]);
  const todayEggs = eggs
    .filter((egg) => egg.date === todayKey)
    .reduce((sum, egg) => sum + (egg.count || 0), 0);
  const yesterdayEggs = eggs
    .filter((egg) => egg.date === yesterdayKey)
    .reduce((sum, egg) => sum + (egg.count || 0), 0);

  const week = useMemo(() => buildDashboardWeek(eggs, todayKey), [eggs, todayKey]);

  const activeHens = hens.filter(isActiveHen).length;
  const remainingChores = chores.filter(chore => !chore.completed).length;
  const flockHens = useMemo(() => hens.filter(isActiveHen), [hens]);
  const todayByHen = useMemo(() => {
    const byHen: Record<string, number> = {};
    for (const egg of eggs) {
      if (egg.date === todayKey && egg.hen_id) byHen[egg.hen_id] = (byHen[egg.hen_id] ?? 0) + (egg.count || 0);
    }
    return byHen;
  }, [eggs, todayKey]);
  const streakInfo = useMemo(() => computeLogStreak(eggs, todayKey), [eggs, todayKey]);
  const loggedDaysCount = useMemo(() => loggedDaySet(eggs, todayKey).size, [eggs, todayKey]);
  const streak = streakInfo.current;
  const loggedToday = streakInfo.loggedToday;
  const weekProgress = useMemo(() => computeWeekProgress(eggs, todayKey), [eggs, todayKey]);
  const season = getSeasonalMode(now);
  const weighing = useFeedWeighing(user?.id, !demo);
  const feedForecast = useMemo(() => hasFeedData && hasEggData
    ? computeFeedForecast(feedRecords, eggs, todayKey, demo ? null : weighing.data) : null,
  [hasFeedData, hasEggData, feedRecords, eggs, todayKey, weighing.data, demo]);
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
    () => hasEggData && hasHenData && hasFeedData
      ? buildPremiumInsights(eggs, hens, feedRecords.map((f) => ({ date: f.date, cost_sek: f.cost })), todayKey) : [],
    [hasEggData, hasHenData, hasFeedData, eggs, hens, feedRecords, todayKey],
  );
  const monthRecap = useMemo(
    () => hasEggData && hasHenData ? computeMonthRecap(eggs, hens, todayKey) : null,
    [hasEggData, hasHenData, eggs, hens, todayKey],
  );
  const seasonKey = `${season}-${season === 'winter' && now.getMonth() <= 2 ? now.getFullYear() - 1 : now.getFullYear()}`;

  useEffect(() => {
    if (!demo) trackSeasonalModeIfChanged(season);
  }, [demo, season]);
  const WeatherIcon = weather ? weatherIcon(weather.code) : ThermometerSun;

  return (
    <div className="today-v3" aria-labelledby="today-heading">
      <header className="today-v3__welcome">
        <img className="today-v3__farm-photo" src="/hero-farm-v2.webp" alt="Rött gårdshus med hönsgård i kvällsljus" width="720" height="335" fetchPriority="high" />
        <div className="today-v3__welcome-body">
          <div className="min-w-0">
            <p className="today-v3__date">{formatDate(now)}</p>
            <h1 id="today-heading">{getGreeting(now)}{firstName ? `, ${firstName}` : ''}.</h1>
            <div className="today-v3__context">
              <Link to="/app/hens"><Bird size={16} aria-hidden="true" />{hasHenData ? `${activeHens} ${activeHens === 1 ? 'höna' : 'hönor'}` : 'Min flock'}</Link>
              {(weather || weatherLoading) && (
                <span className="today-v3__weather" aria-label={weather ? `Vädret just nu, ${Math.round(weather.temperature)} grader` : 'Hämtar väder'}>
                  <WeatherIcon size={17} aria-hidden="true" />
                  {weather ? `${Math.round(weather.temperature)}°` : '…'}
                </span>
              )}
            </div>
          </div>
          <nav className="today-v3__shortcuts" aria-label="Dagens genvägar">
            <a href="#today-eggs">Logga ägg <ArrowUpRight size={15} aria-hidden="true" /></a>
            <a href="#today-chores">{hasChoreData && chores.length > 0
              ? remainingChores > 0 ? `${remainingChores} ${remainingChores === 1 ? 'syssla' : 'sysslor'} kvar` : 'Sysslorna är klara'
              : 'Dagens sysslor'} <ArrowUpRight size={15} aria-hidden="true" /></a>
          </nav>
        </div>
      </header>

      <div className="today-v3__workspace">
        <div id="today-eggs" className="today-v3__egg" tabIndex={-1}>
          {!hasEggData ? (
            <QueryNotice loading={eggsLoading} title={eggsLoading ? 'Hämtar äggloggen…' : 'Kunde inte läsa äggloggen'} onRetry={() => { void reloadEggs(); }} />
          ) : (
            <>
              {eggsError && <CachedDataNotice title="Visar senast hämtade ägg. Uppdateringen misslyckades." onRetry={() => { void reloadEggs(); }} />}
              <QuickEggLogCard
                key={todayKey}
                todayEggs={todayEggs}
                todayEggRowIds={todayRows}
                todayEggEntries={todayEggEntries}
                loggedToday={loggedToday}
                loggedDaysCount={loggedDaysCount}
                demo={demo}
                allowZeroDay={hasHenData && activeHens > 0}
                hens={flockHens}
                todayByHen={todayByHen}
                yesterdayEggs={eggs.some((egg) => egg.date === yesterdayKey) ? yesterdayEggs : undefined}
                streak={streak}
              />
              {!hasHenData ? (
                <QueryNotice loading={hensLoading} title={hensLoading ? 'Hämtar flocken…' : 'Kunde inte läsa flocken'} onRetry={() => { void reloadHens(); }} />
              ) : hensError && (
                <CachedDataNotice title="Visar senast hämtade flock. Uppdateringen misslyckades." onRetry={() => { void reloadHens(); }} />
              )}
            </>
          )}
        </div>

        <section id="today-chores" className="today-v3__panel today-v3__chores" aria-labelledby="farm-today-heading" tabIndex={-1}>
          <div className="today-v3__section-heading">
            <h2 id="farm-today-heading">Dagens sysslor</h2>
            <Link to="/app/tasks" className="today-v3__link">Alla sysslor <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </div>
          {!hasChoreData ? (
            <QueryNotice loading={choresLoading} title={choresLoading ? 'Hämtar dagens sysslor…' : 'Kunde inte läsa dagens sysslor'} onRetry={() => { void reloadChores(); }} />
          ) : (
            <>
              {choresError && <CachedDataNotice title="Visar senast hämtade sysslor. Uppdateringen misslyckades." onRetry={() => { void reloadChores(); }} />}
              {chores.length > 0 ? <TodayChoresInline chores={chores} /> : (
                <div className="today-v3__empty">
                  <p>Du har inga sysslor inlagda ännu.</p>
                  <Link to="/app/tasks" className="today-v3__link">Lägg till en syssla <ArrowUpRight size={16} aria-hidden="true" /></Link>
                </div>
              )}
            </>
          )}
          {!demo && <CoopDoor />}
        </section>

        <div className="today-v3__notes">
          <FarmPulseCard items={pulseItems} reminders={openReminders} seasonKey={seasonKey} />
          <DiaryCard demo={demo} />
          {!demo && <Link to="/app/egg-sales" className="today-v3__ask"><span>Agdas äggbod</span><ArrowUpRight size={16} aria-hidden="true" /></Link>}
          <Link to="/app/agda" className="today-v3__ask"><MessageCircle size={19} aria-hidden="true" /><span>Fråga Agda</span><ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>

        {hasEggData && <section className="today-v3__panel today-v3__week" aria-labelledby="week-heading">
          <div className="today-v3__section-heading">
            <h2 id="week-heading">Flockens vecka</h2>
            <Link to="/app/statistics" className="today-v3__link">Statistik <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="today-v3__week-total">
            <strong>{week.total.toLocaleString('sv-SE')}</strong>
            <div><span>ägg senaste 7 dagarna</span><small>{week.loggedDays} av 7 dagar loggade</small></div>
          </div>
          <figure className="today-v3__chart">
            <figcaption className="sr-only">Registrerade ägg de senaste sju dagarna. Dagens insamling pågår.</figcaption>
            <ol aria-label="Ägg dag för dag">
              {week.days.map((day) => {
                const date = new Date(`${day.date}T12:00:00`);
                const label = day.isToday ? 'Idag' : date.toLocaleDateString('sv-SE', { weekday: 'short' });
                return (
                  <li key={day.date} className={day.isToday ? 'is-today' : undefined}>
                    <span className="sr-only">{date.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}, {day.logged ? `${day.count} ägg` : 'ingen loggning'}{day.isToday ? ', dagen pågår' : ''}</span>
                    <span aria-hidden="true" className="today-v3__bar-count">{day.logged ? day.count : '–'}</span>
                    <span aria-hidden="true" className="today-v3__bar-track"><span className={day.logged ? 'is-logged' : 'is-missing'} style={{ height: `${(day.count / week.max) * 100}%` }} /></span>
                    <span aria-hidden="true" className="today-v3__bar-label">{label}</span>
                  </li>
                );
              })}
            </ol>
            <p className="today-v3__chart-note">{week.loggedDays < 7 ? '– betyder ingen loggning. ' : ''}Idag pågår fortfarande.</p>
          </figure>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">Veckans insikter och månadsbild</summary>
            {weekProgress && activeHens > 0 && <WeekRingCard week={weekProgress} streak={streak} winter={season === 'winter'} demo={demo} />}
            {monthPace && monthPace.soFar > 0 && (
              <p className="today-v3__month" data-testid="month-pace"><span>{monthPace.monthLabel.charAt(0).toUpperCase() + monthPace.monthLabel.slice(1)}</span><strong>{monthPace.soFar.toLocaleString('sv-SE')} ägg hittills</strong></p>
            )}
            <WeekInsightLine insights={weekInsights} isPlus={canSeeInsights} demo={demo} />
            {monthRecap && <MonthRecapShare recap={monthRecap} demo={demo} />}
          </details>
        </section>}

        {hasEggData && hasHenData && <HenRaceCard eggs={eggs} hens={flockHens} today={todayKey} />}

        {monthRecap && isRecapWindow(todayKey) && (
          <MonthRecapCard recap={monthRecap} eggs={eggs} hens={hens} isPlus={canDownloadReports} demo={demo} />
        )}
      </div>

      {!demo && hasEggData && hasHenData && hasFeedData && (
        <OnboardingChecklistCard hensCount={hens.length} loggedDaysCount={loggedDaysCount} feedRecordsCount={feedRecords.length} />
      )}
      <TrialExpiryBanner />
    </div>
  );
}
