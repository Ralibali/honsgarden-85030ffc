import type { Hen, api } from '@/lib/api';
import { todayLocal } from '@/lib/datetime';

type Changes = Parameters<typeof api.updateHen>[1];
type Status = 'active' | 'sold' | 'deceased';

export function birdDraft(bird: Hen) {
  const status: Status = bird.is_active ? 'active' : bird.death_date ? 'deceased' : 'sold';
  return {
    species: bird.species || 'chicken',
    hen_type: bird.hen_type || 'hen',
    name: bird.name || '',
    breed: bird.breed || '',
    color: bird.color || '',
    shell_color: bird.shell_color || '',
    birth_date: bird.birth_date || '',
    notes: bird.notes || '',
    flock_id: bird.flock_id || 'none',
    status,
    death_date: bird.death_date || '',
    death_cause: bird.death_cause || '',
  };
}

// A stage correction must not overwrite an unrelated edit from another member.
export function birdChanges(bird: Hen, draft: ReturnType<typeof birdDraft>): Changes {
  const before = birdDraft(bird);
  const changes: Changes = {};
  if (draft.hen_type !== before.hen_type) changes.hen_type = draft.hen_type;
  if (draft.species !== before.species && !bird.hatch_session_id && !bird.mother_id && !bird.father_id) {
    changes.species = draft.species;
  }
  if (draft.name !== before.name) changes.name = draft.name;
  for (const key of ['breed', 'color', 'birth_date', 'notes'] as const) {
    if (draft[key] !== before[key]) changes[key] = draft[key] || null;
  }
  if (draft.shell_color !== before.shell_color && !['rooster', 'chick'].includes(draft.hen_type)) {
    changes.shell_color = draft.shell_color || null;
  }
  if (draft.flock_id !== before.flock_id) changes.flock_id = draft.flock_id === 'none' ? null : draft.flock_id;
  if (draft.status !== before.status || draft.death_date !== before.death_date || draft.death_cause !== before.death_cause) {
    changes.is_active = draft.status === 'active';
    changes.death_date = draft.status === 'deceased' ? draft.death_date || todayLocal() : null;
    changes.death_cause = draft.status === 'deceased' ? draft.death_cause || null : draft.status === 'sold' ? 'Såld' : null;
  }
  return changes;
}

// updateHen may return the current row after an update that affected zero rows.
export function confirmsBirdChanges(bird: Hen, changes: Changes, saved: Hen) {
  return saved.id === bird.id && saved.user_id === bird.user_id && saved.hatch_session_id === bird.hatch_session_id &&
    saved.species === (changes.species ?? bird.species) &&
    (Object.keys(changes) as (keyof Changes)[]).every(key => saved[key] === changes[key]);
}

export function birdEditError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message === 'En förälder måste vara äldre än sin avkomma.') {
    return 'Kontrollera kläckdatumet mot stamtavlan. En förälder måste vara äldre än sin avkomma.';
  }
  if (message === 'Fågelns roll är knuten till avkomma eller avelspar.') {
    return 'Fågeln är registrerad som förälder eller ingår i ett avelspar. Kontrollera kopplingen i stamtavlan eller under Avel innan du ändrar rollen.';
  }
  if (message === 'Fågelns art är knuten till dess kull eller avelspar.') {
    return 'Fågelns art är knuten till en kull, avkomma eller ett avelspar. Kontrollera kopplingen innan du ändrar art.';
  }
  return 'Det gick inte att bekräfta ändringen. Kontrollera anslutningen och att du får redigera profilen.';
}
