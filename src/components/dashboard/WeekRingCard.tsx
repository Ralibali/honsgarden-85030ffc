import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Check, Minus } from 'lucide-react';
import type { WeekProgress } from '@/lib/logStreak';
import './daily-rhythm.css';

interface Props {
  week: WeekProgress;
  streak: number;
  winter?: boolean;
  demo?: boolean;
}

/** Kalenderveckans registreringar, även äggfria dagar, utan en avbrytande firningsdialog. */
export default function WeekRingCard({ week, streak, demo = false }: Props) {
  const headingId = useId();

  return (
    <div className="week-rhythm" aria-labelledby={headingId}>
      <div className="week-rhythm__heading">
        <h3 id={headingId}>Loggade dagar den här veckan</h3>
        {streak >= 2 && <span>{streak} dagar i rad</span>}
      </div>
      <ol className="week-rhythm__days" aria-label="Veckans registreringar">
        {week.days.map((day) => {
          const date = new Date(`${day.date}T12:00:00`);
          const dateLabel = date.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });
          const status = day.logged ? 'loggad' : day.isFuture ? 'kommande dag' : day.isToday ? 'inte loggad än' : 'ingen loggning';
          const state = day.logged ? 'logged' : day.isFuture ? 'future' : day.isToday ? 'today' : 'missing';
          const canBackfill = !demo && !day.logged && !day.isToday && !day.isFuture;
          const dayContent = (
            <>
              <time dateTime={day.date} className="week-rhythm__date" aria-hidden="true">
                <span>{day.isToday ? 'Idag' : day.label}</span>
                <span>{date.getDate()}/{date.getMonth() + 1}</span>
              </time>
              <span className="week-rhythm__mark" aria-hidden="true">
                {day.logged ? <Check size={13} strokeWidth={2.5} /> : !day.isToday && !day.isFuture ? <Minus size={11} /> : null}
              </span>
            </>
          );
          return (
            <li key={day.date} data-state={state} aria-current={day.isToday ? 'date' : undefined} aria-label={`${dateLabel}${day.isToday ? ', idag' : ''}: ${status}`}>
              {canBackfill ? (
                <Link
                  to={`/app/eggs?log=1&date=${day.date}`}
                  className="week-rhythm__day-link"
                  aria-label={`Logga ägg för ${dateLabel}, ingen loggning`}
                  title={`Logga ägg för ${dateLabel}`}
                >{dayContent}</Link>
              ) : dayContent}
            </li>
          );
        })}
      </ol>
      <p className="week-rhythm__summary" data-testid="week-ring-summary">
        {week.perfect ? 'Alla sju dagar har en registrering.' : `${week.loggedCount} av 7 dagar loggade`}
      </p>
    </div>
  );
}
