/** Parent links are identities (profile id or ring number), never display names. */
export type PedigreeBird = {
  id: string;
  name: string;
  mother_id?: string | null;
  father_id?: string | null;
};

export type Kinship = {
  kind: 'related' | 'unknown' | 'invalid' | 'unmatched';
  title: string;
  detail: string;
  incomplete: boolean;
};

function invalid(detail: string): Kinship {
  return { kind: 'invalid', title: 'Kontrollera stamtavlan', detail, incomplete: true };
}

/**
 * Inspect paths from *both birds themselves* so a parent–offspring pairing
 * cannot slip through. A matching path is evidence of a shared relative,
 * not a genetic coefficient. Missing links never count as unrelated.
 */
export function checkKinship(
  birds: readonly PedigreeBird[], roosterId: string, henId: string, generations = 4,
): Kinship {
  if (!Number.isInteger(generations) || generations < 1 || generations > 4)
    return invalid('Välj mellan en och fyra generationer.');
  if (roosterId && roosterId === henId) return invalid('Välj två olika individer.');

  const byId = new Map<string, PedigreeBird>();
  const conflicts = new Set<string>();
  for (const bird of birds) {
    if (!bird.id) continue;
    const existing = byId.get(bird.id);
    if (!existing) {
      byId.set(bird.id, { ...bird });
      continue;
    }
    for (const field of ['mother_id', 'father_id'] as const) {
      if (!bird[field]) continue;
      if (existing[field] && existing[field] !== bird[field]) conflicts.add(bird.id);
      existing[field] = bird[field];
    }
  }
  if (!byId.has(roosterId) || !byId.has(henId))
    return { kind: 'unknown', title: 'För lite underlag', detail: 'Båda djuren behöver finnas i underlaget.', incomplete: true };

  let incomplete = false;
  let inconsistent = false;
  const roles = new Map([[roosterId, 'father_id'], [henId, 'mother_id']]);
  function ancestors(root: string) {
    const depths = new Map<string, number>();
    const path = new Set<string>();
    function visit(id: string, depth: number) {
      if (path.has(id) || conflicts.has(id)) {
        inconsistent = true;
        return;
      }
      depths.set(id, Math.min(depths.get(id) ?? Infinity, depth));
      if (depth === generations) return;
      const bird = byId.get(id);
      path.add(id);
      for (const field of ['mother_id', 'father_id'] as const) {
        const parent = bird?.[field];
        if (!parent) {
          incomplete = true;
          continue;
        }
        if (roles.has(parent) && roles.get(parent) !== field) inconsistent = true;
        roles.set(parent, field);
        visit(parent, depth + 1);
      }
      path.delete(id);
    }
    visit(root, 0);
    return depths;
  }
  const left = ancestors(roosterId);
  const right = ancestors(henId);
  if (inconsistent)
    return invalid('En individ har motstridiga föräldrauppgifter eller finns bland sina egna förfäder.');

  const shared = [...left.keys()].filter(id => right.has(id));
  const scope = generations === 1 ? 'en generation' : generations + ' generationer';
  if (!shared.length) {
    if (incomplete) return {
      kind: 'unknown', title: 'För lite underlag',
      detail: 'Inga gemensamma anor hittades bland kända länkar. Fyll i saknade föräldrar för att jämföra ' + scope + '.',
      incomplete,
    };
    return {
      kind: 'unmatched', title: 'Ingen gemensam ana hittad',
      detail: 'Kontrollen omfattar ' + scope + ' bakåt. Släktskap längre tillbaka kan finnas.',
      incomplete,
    };
  }

  const name = (id: string) => byId.get(id)?.name || 'Okänd individ';
  const direct = left.has(henId) ? henId : right.has(roosterId) ? roosterId : '';
  const parents = shared.filter(id => left.get(id) === 1 && right.get(id) === 1);
  let title: string;
  let detail: string;
  if (direct) {
    const other = direct === henId ? roosterId : henId;
    const depth = direct === henId ? left.get(henId) : right.get(roosterId);
    title = depth === 1 ? 'Förälder och avkomma' : 'Släkt i rakt nedstigande led';
    detail = name(direct) + ' finns i stamtavlan för ' + name(other) + '.';
  } else if (parents.length) {
    title = parents.length === 2 ? 'Helsyskon' : 'En gemensam förälder';
    detail = 'Båda har ' + parents.map(name).join(' och ') + (parents.length === 2 ? ' som föräldrar.' : ' som förälder.');
  } else {
    const distance = (id: string) => (left.get(id) ?? 0) + (right.get(id) ?? 0);
    shared.sort((a, b) => distance(a) - distance(b));
    const closest = shared[0];
    title = 'Gemensam ana';
    detail = name(closest) + ' finns i båda stamtavlorna (led ' + left.get(closest) + ' och ' + right.get(closest) + ').';
  }
  return {
    kind: 'related', title,
    detail: detail + (incomplete ? ' Fler släktband kan finnas eftersom uppgifter saknas.' : ''),
    incomplete,
  };
}
