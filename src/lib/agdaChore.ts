import type { QueryClient } from '@tanstack/react-query';
import { agdaEggWeeks } from '../../supabase/functions/_shared/agdaEggWeeks';
import { formatDate, todayLocal } from '@/lib/datetime';

type Egg = { date: string; count: number | null; pending?: boolean };
type Chore = { title: string; completed: boolean; next_due_at?: string | null };
type Suggestion = { title: string; reason: string; eggDate?: string; existing?: boolean };

function normalized(title: string) {
  return title.trim().replace(/\s+/g, ' ').toLocaleLowerCase('sv-SE');
}

export function hasChore(chores: readonly Pick<Chore, 'title'>[], title: string) {
  return chores.some(chore => normalized(chore.title) === normalized(title));
}

/** The model never chooses a target, a task title or a date. */
export function suggestAgdaChore(
  eggs: readonly Egg[], chores: readonly Chore[], today: string,
): Suggestion | null {
  const { missingDate, notice, recent, previous } = agdaEggWeeks(eggs, today);
  let draft: Suggestion | undefined;
  if (missingDate) {
    const day = formatDate(missingDate + 'T12:00:00Z', 'sv-SE', 'Europe/Stockholm',
      { day: 'numeric', month: 'long', year: 'numeric' });
    draft = {
      title: 'Kontrollera äggplocket den ' + day,
      reason: 'Äggboken saknar en registrering för den dagen. Fyll i antalet om du vet hur många det blev.',
      eggDate: missingDate,
    };
  } else if (notice && !eggs.some(egg => egg.pending)) {
    draft = {
      title: 'Stäm av veckans äggplock mot Äggboken',
      reason: 'De senaste sju avslutade dagarna registrerades ' + recent.eggs +
        ' ägg mot ' + previous.eggs + ' veckan före. Kontrollera att alla plock kommit med.',
    };
  }
  if (draft && !hasChore(chores, draft.title)) return draft;

  // If a task already exists, link to it instead of creating another copy.
  const due = chores
    .filter(chore => !chore.completed && chore.next_due_at && chore.next_due_at.slice(0, 10) <= today)
    .sort((a, b) => a.next_due_at!.localeCompare(b.next_due_at!))[0];
  return due ? {
    title: due.title, existing: true,
    reason: 'Sysslan är planerad till ' + due.next_due_at!.slice(0, 10) + ' och är inte avbockad idag.',
  } : null;
}

// This key is held only in the current account's QueryClient, never persisted
// by FarmQueryProvider. Keep no title or farm data in URLs or browser history.
const draftKey = ['agda-chore-draft'] as const;

export function prepareAgdaChore(client: QueryClient, title: string) {
  client.setQueryData(draftKey, { title, day: todayLocal() });
}

export function readAgdaChore(client: QueryClient) {
  const draft = client.getQueryState<{ title: string; day: string }>(draftKey);
  if (!draft?.data || draft.data.day !== todayLocal() || Date.now() - draft.dataUpdatedAt > 60_000) return '';
  const eggs = client.getQueryData<Egg[]>(['eggs']);
  const chores = client.getQueryData<Chore[]>(['daily-chores']);
  if (!eggs || !chores) return '';
  const suggestion = suggestAgdaChore(eggs, chores, draft.data.day);
  return suggestion && !suggestion.existing && suggestion.title === draft.data.title ? suggestion.title : '';
}

export function clearAgdaChore(client: QueryClient) {
  client.removeQueries({ queryKey: draftKey, exact: true });
}
