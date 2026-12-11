import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { hapticSuccess } from '@/lib/haptics';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { trackEvent } from '@/lib/analytics';
import './daily-rhythm.css';

interface ChoreRow {
  id: string;
  title: string;
  completed?: boolean;
  completionId?: string;
  completedBy?: string;
  completedAt?: string;
}

interface ChoreChange {
  id: string;
  complete: boolean;
  completionId?: string;
}

const MAX_ROWS = 5;
const CHORES_KEY = ['daily-chores'] as const;
const MUTATION_KEY = ['today-chore-completion'] as const;

function completionText(chore: ChoreRow): string | undefined {
  if (!chore.completed) return undefined;
  const date = chore.completedAt ? new Date(chore.completedAt) : null;
  const time = date && Number.isFinite(date.getTime())
    ? date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
    : undefined;
  return [chore.completedBy, time ? `kl. ${time}` : undefined].filter(Boolean).join(' · ') || undefined;
}

/** Avbockning och ångra delar samma rad, så fokus och kvittot finns kvar. */
export default function TodayChoresInline({ chores }: { chores: ChoreRow[] }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const idPrefix = useId();
  // Ref-låset stoppar också ett andra klick innan React hunnit rendera sparläget.
  const savingIds = useRef(new Set<string>());
  const serverPendingIds = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState(false);

  const change = useMutation({
    mutationKey: MUTATION_KEY,
    networkMode: 'always',
    mutationFn: ({ id, complete, completionId }: ChoreChange) => {
      if (!navigator.onLine) throw new Error('Du är offline. Anslut till internet och försök igen.');
      return complete ? api.completeChore(id) : api.uncompleteChore(id, completionId);
    },
    onMutate: async ({ id, complete }) => {
      await queryClient.cancelQueries({ queryKey: CHORES_KEY });
      const current = queryClient.getQueryData<ChoreRow[]>(CHORES_KEY) ?? chores;
      const previous = current.find((chore) => chore.id === id);
      queryClient.setQueryData<ChoreRow[]>(CHORES_KEY, (old = current) => old.map((chore) => chore.id === id
        ? { ...chore, completed: complete, completionId: undefined, completedBy: undefined, completedAt: undefined }
        : chore));
      return { previous };
    },
    onError: (error: Error, { id, complete }, context) => {
      const previous = context?.previous;
      if (previous) {
        // Återställ bara denna rads status. En annan syssla kan redan ha sparats.
        queryClient.setQueryData<ChoreRow[]>(CHORES_KEY, (old) => old?.map((chore) => chore.id === id
          ? {
              ...chore,
              completed: previous.completed,
              completionId: previous.completionId,
              completedBy: previous.completedBy,
              completedAt: previous.completedAt,
            }
          : chore));
      }
      toast({ title: complete ? 'Kunde inte bocka av' : 'Kunde inte ångra', description: error.message, variant: 'destructive' });
    },
    onSuccess: (_result, { complete }) => {
      hapticSuccess();
      if (complete) trackEvent('Today Chore Completed', {});
    },
    onSettled: async (_result, _error, { id }) => {
      serverPendingIds.current.delete(id);
      try {
        // Vänta in parallella ändringar innan serverdata ersätter optimismen.
        // Då kan en tidig refetch inte visa en fortfarande sparande rad som ogjord.
        if (serverPendingIds.current.size === 0) {
          await queryClient.invalidateQueries({ queryKey: CHORES_KEY });
        }
      } finally {
        savingIds.current.delete(id);
        setPendingIds(new Set(savingIds.current));
      }
    },
  });

  const canUndo = (chore: ChoreRow) => Boolean(chore.completionId) || user?.id === 'demo-user';
  const toggle = (chore: ChoreRow) => {
    if (savingIds.current.has(chore.id) || (chore.completed && !canUndo(chore))) return;
    savingIds.current.add(chore.id);
    serverPendingIds.current.add(chore.id);
    setPendingIds(new Set(savingIds.current));
    change.mutate({ id: chore.id, complete: !chore.completed, completionId: chore.completionId });
  };

  if (chores.length === 0) return null;
  const completedCount = chores.filter((chore) => chore.completed).length;
  const remainingCount = chores.length - completedCount;
  const hiddenRemaining = chores.slice(MAX_ROWS).filter((chore) => !chore.completed).length;
  const listId = `${idPrefix}-chores`;
  // Keep the stored order while completing/undoing, including expanded rows.
  const visibleChores = expanded ? chores : chores.slice(0, MAX_ROWS);

  return (
    <div className="daily-chores">
      <div className="daily-chores__summary">
        <p aria-live="polite" aria-atomic="true"><strong>{remainingCount === 0 ? 'Alla klara' : `${remainingCount} kvar`}</strong> · <span>{completedCount} av {chores.length} klara</span></p>
        <span className="daily-chores__progress" aria-hidden="true"><span style={{ width: `${completedCount / chores.length * 100}%` }} /></span>
      </div>
      <ul id={listId} className="daily-chores__list" aria-label="Dagens sysslor">
        {visibleChores.map((chore) => {
          const saving = pendingIds.has(chore.id);
          const undoAvailable = canUndo(chore);
          const readOnly = Boolean(chore.completed && !undoAvailable);
          const metadata = saving ? 'Sparar…' : completionText(chore) ?? (readOnly ? 'Klar' : undefined);
          const metadataId = `${idPrefix}-${chore.id}-completion`;
          return (
            <li key={chore.id}>
              <label className={`daily-chores__row${chore.completed ? ' is-complete' : ''}${saving ? ' is-saving' : ''}`}>
                <input
                  type="checkbox"
                  checked={Boolean(chore.completed)}
                  aria-disabled={saving || undefined}
                  aria-readonly={readOnly || undefined}
                  onChange={() => toggle(chore)}
                  aria-label={chore.completed ? undoAvailable ? `Ångra ${chore.title}` : `${chore.title}, klar` : `Bocka av ${chore.title}`}
                  aria-describedby={metadata ? metadataId : undefined}
                  aria-busy={saving || undefined}
                />
                <span className="daily-chores__check" aria-hidden="true">
                  {saving ? <Loader2 className="daily-rhythm__spinner" size={14} /> : chore.completed ? <Check size={15} strokeWidth={2.5} /> : null}
                </span>
                <span className="daily-chores__copy">
                  <span className="daily-chores__title">{chore.title}</span>
                  {metadata && <small id={metadataId}>{metadata}</small>}
                </span>
                {chore.completed && undoAvailable && !saving && <span className="daily-chores__undo" aria-hidden="true">Ångra</span>}
              </label>
            </li>
          );
        })}
      </ul>
      {chores.length > MAX_ROWS && (
        <div className="flex flex-wrap gap-x-4">
          <button type="button" className="daily-rhythm__link daily-chores__all" aria-expanded={expanded} aria-controls={listId}
            onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Visa färre sysslor' : hiddenRemaining > 0 ? `Visa fler sysslor (${hiddenRemaining} kvar)` : `Visa alla ${chores.length} sysslor`}
          </button>
          <Link to="/app/tasks" className="daily-rhythm__link daily-chores__all">
            Hantera sysslor <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}
