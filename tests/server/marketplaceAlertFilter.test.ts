// @vitest-environment node
// A saved search term becomes part of a PostgREST `or` filter that runs with
// the service-role key. These tests read the filter the function builds and
// parse it the way PostgREST does, so a term can only ever match title or
// description text, never add conditions on other columns.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICE_KEY, loadFunction } from './edgeFunctionHarness';

/** Splits a PostgREST logic tree on commas outside double quotes and unquotes values. */
function parseOr(filter: string) {
  const conditions: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < filter.length; i += 1) {
    const char = filter[i];
    if (quoted && char === '\\') { current += filter[i + 1]; i += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === ',' && !quoted) { conditions.push(current); current = ''; continue; }
    current += char;
  }
  conditions.push(current);
  return conditions.map((condition) => {
    const [column, operator, ...value] = condition.split('.');
    return { column, operator, value: value.join('.') };
  });
}

async function filterFor(searchTerm: string) {
  const fn = loadFunction('marketplace-alerts-dispatch', {
    marketplace_alerts: [{ id: 'a1', user_id: 'u1', is_active: true, category: null, region: null, search_term: searchTerm, last_notified_at: null, created_at: new Date(0).toISOString() }],
    marketplace_listings: [],
    profiles: [],
  });
  await fn.handler(new Request('https://test.invalid/fn', { method: 'POST', headers: { Authorization: `Bearer ${SERVICE_KEY}` } }));
  const call = fn.calls.find((c) => c.table === 'marketplace_listings' && c.method === 'or');
  expect(call).toBeDefined();
  return parseOr(String(call!.args[0]));
}

beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('marketplace alert search filter', () => {
  it('matches an ordinary term in title or description', async () => {
    expect(await filterFor('Brahma')).toEqual([
      { column: 'title', operator: 'ilike', value: '%Brahma%' },
      { column: 'description', operator: 'ilike', value: '%Brahma%' },
    ]);
  });

  it.each([
    ['a comma and another condition', 'x,user_id.eq.00000000-0000-4000-8000-000000000001'],
    ['a closing parenthesis and a new group', 'x),and(status.eq.draft'],
    ['quotes and backslashes', 'a"b\\"c,d'],
    ['dots in the term', 'ver.2.0'],
  ])('keeps %s inside the search text', async (_label, term) => {
    const conditions = await filterFor(term);
    expect(conditions.map((c) => `${c.column}.${c.operator}`)).toEqual(['title.ilike', 'description.ilike']);
    const literal = term.replace(/[\\%_]/g, (m) => `\\${m}`);
    for (const condition of conditions) expect(condition.value).toBe(`%${literal}%`);
  });

  it('treats % and _ in the term as plain characters', async () => {
    const [title] = await filterFor('100%_ekologiskt');
    expect(title.value).toBe('%100\\%\\_ekologiskt%');
  });
});
