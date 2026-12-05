import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, Loader2, X } from 'lucide-react';
import type { PulseItem } from '@/lib/farmPulse';
import { completeReminder, REMINDERS_QUERY_KEY, type ReminderLike } from '@/lib/reminderSchedule';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';
import { hapticSuccess } from '@/lib/haptics';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { trackEvent } from '@/lib/analytics';
import './daily-rhythm.css';

const DISMISS_KEY = 'hg_pulse_dismissed_v1';
type ReminderRow = ReminderLike & { user_id?: string };

function readDismissed(userId: string | undefined): string[] {
  try {
    const raw = readScoped(userId, DISMISS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

interface Props {
  items: PulseItem[];
  /** Ägar-id behövs för att erbjuda avbockning; delade påminnelser kan läsas. */
  reminders: ReminderRow[];
  /** En avfärdad säsongsrad kommer tillbaka nästa år. */
  seasonKey: string;
}

/** Gårdens läge behåller datans prioritering och utelämnas när listan är tom. */
export default function FarmPulseCard({ items, reminders, seasonKey }: Props) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(user?.id));
  const completionLock = useRef<string | null>(null);
  const [completing, setCompleting] = useState<string | null>(null);

  const complete = useMutation({
    networkMode: 'always',
    mutationFn: async (reminderId: string) => {
      if (!navigator.onLine) throw new Error('Du är offline. Anslut till internet och försök igen.');
      const row = reminders.find((reminder) => reminder.id === reminderId);
      if (!row || !user?.id) throw new Error('Påminnelsen kunde inte hittas. Ladda om och försök igen.');
      // Påminnelser delas för läsning; nuvarande UPDATE-policy kräver ägarskap.
      if (row.user_id !== user.id) throw new Error('Det är påminnelsens ägare som kan bocka av den.');
      return completeReminder(row, user.id);
    },
    onSuccess: async (result) => {
      hapticSuccess();
      trackEvent('Farm Pulse Reminder Completed', { recurring: result.nextDueDate ? 'yes' : 'no' });
      toast({ title: 'Påminnelsen är klar', description: result.nextDueDate ? 'Nästa tillfälle finns bland påminnelserna.' : undefined });
      await queryClient.invalidateQueries({ queryKey: REMINDERS_QUERY_KEY });
    },
    onError: (error: Error) => toast({ title: 'Kunde inte bocka av', description: error.message, variant: 'destructive' }),
    onSettled: () => {
      completionLock.current = null;
      setCompleting(null);
    },
  });

  const markComplete = (reminderId: string) => {
    if (completionLock.current) return;
    completionLock.current = reminderId;
    setCompleting(reminderId);
    complete.mutate(reminderId);
  };

  const dismissKey = (item: PulseItem) => item.kind === 'season' ? `${item.id}:${seasonKey}` : null;
  const visible = items.filter((item) => {
    const key = dismissKey(item);
    return !key || !dismissed.includes(key);
  });
  if (visible.length === 0) return null;

  const dismiss = (item: PulseItem) => {
    const key = dismissKey(item);
    if (!key) return;
    const next = [...dismissed.filter((stored) => !stored.startsWith(`${item.id}:`)), key];
    setDismissed(next);
    writeScoped(user?.id, DISMISS_KEY, JSON.stringify(next));
  };
  const trackOpen = (item: PulseItem) => trackEvent('Farm Pulse Opened', { kind: item.kind });

  return (
    <section className="today-v3__journal farm-pulse" aria-labelledby="farm-pulse-heading">
      <div className="today-v3__section-heading"><h2 id="farm-pulse-heading">Gårdens läge</h2></div>
      <ul className="today-v3__journal-lines" role="list">
        {visible.map((item) => {
          const reminder = item.reminderId ? reminders.find((row) => row.id === item.reminderId) : undefined;
          const canComplete = Boolean(user?.id && reminder?.user_id === user.id);
          const busy = completing === item.reminderId;
          const canDismiss = dismissKey(item) !== null;
          const href = item.href ?? (item.reminderId ? '/app/reminders' : undefined);
          return (
            <li key={item.id} className="today-v3__journal-line farm-pulse__row" data-tone={item.tone}>
              <div className="today-v3__line-copy">
                <strong>{item.title}</strong>
                <small>{item.detail}</small>
                {canDismiss && href && (
                  <Link to={href} onClick={() => trackOpen(item)} className="daily-rhythm__link farm-pulse__season-link">
                    {item.ctaLabel ?? 'Öppna'} <ChevronRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </div>
              {item.reminderId && canComplete ? (
                <button
                  type="button"
                  onClick={() => markComplete(item.reminderId!)}
                  disabled={completing !== null}
                  className="farm-pulse__complete"
                  aria-label={`Markera ${item.title} som klar`}
                  aria-busy={busy || undefined}
                >
                  {busy ? <Loader2 size={15} className="daily-rhythm__spinner" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
                  {busy ? 'Sparar' : 'Klar'}
                </button>
              ) : href && !canDismiss ? (
                <Link to={href} onClick={() => trackOpen(item)} className="daily-rhythm__link farm-pulse__open" aria-label={`${item.reminderId ? 'Visa' : item.ctaLabel ?? 'Öppna'} ${item.title}`}>
                  {item.reminderId ? 'Visa' : item.ctaLabel ?? 'Öppna'} <ChevronRight size={15} aria-hidden="true" />
                </Link>
              ) : null}
              {canDismiss && (
                <button type="button" onClick={() => dismiss(item)} className="farm-pulse__dismiss" aria-label="Dölj för den här säsongen">
                  <X size={17} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
