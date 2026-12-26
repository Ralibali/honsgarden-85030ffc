import { describe, expect, it, vi, afterEach } from 'vitest';
import { hatchSummary, hatchTimeline } from '../hatchTimeline';
import { isSpecies, speciesKeys } from '../hatchSpecies';
import { readToolDraft, discardToolDraft, storeToolDraft } from '../tools/resultDraft';
import { loginDestination } from '../authDestination';

describe('Kullar över kalendergränser', () => {
  it.each([
    ['chicken', 21, 21],
    ['quail', 17, 17],
    ['duck', 28, 28],
    ['muscovy', 35, 37],
    ['goose', 28, 34],
    ['turkey', 28, 28],
  ] as const)('visar rätt dagar för %s, även över sommartid', (species, duration, lastDay) => {
    const plan = hatchTimeline({ start_date: '2026-03-20', species }, '2026-04-04')!;
    expect(plan).toMatchObject({ duration, lastDay, elapsed: 15 });
    expect(plan.milestones.map((m) => m.day)).toEqual(species === 'chicken' ? [7, 14, 18] : []);
    expect(hatchSummary(hatchTimeline({ start_date: '2026-03-20', species }, plan.end)!)).not.toContain(
      'följa upp'
    );
  });

  it('respekterar äldre datum och saknad art utan att flytta resultatet', () => {
    const record = { start_date: '2026-12-20', expected_hatch_date: '2027-01-11' };
    expect(hatchTimeline(record, '2026-12-19')?.first).toBe('2027-01-11');
    expect(hatchSummary(hatchTimeline(record, '2026-12-19')!)).toBe('Planerad start om 1 dag');
    expect(hatchSummary(hatchTimeline(record, '2027-01-12')!)).toBe('Dags att följa upp');
    expect(hatchTimeline({ start_date: '2026-02-29' }, '2026-03-20')).toBeNull();
    expect(speciesKeys).toHaveLength(6);
    expect(isSpecies('constructor')).toBe(false);
  });
});

describe('Verktygsutkast', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });
  it('överlever en inloggning och raderas efter bekräftelse', () => {
    const draft = { kind: 'hatching', startDate: '2026-06-07', species: 'duck' } as const;
    const id = storeToolDraft(draft);
    const path = '/app/avel?tab=hatching&draft=' + id;
    const destination = loginDestination(new URLSearchParams({ returnTo: path }));
    expect(destination).toBe(path);
    expect(destination).not.toContain(draft.startDate);
    expect(readToolDraft(id)).toEqual(draft);
    discardToolDraft(id);
    expect(readToolDraft(id)).toBeNull();
  });
  it('förkastar fel nyckel, föråldrade och ogiltiga värden', () => {
    const id = storeToolDraft({ kind: 'diary', text: 'Utfall' });
    expect(readToolDraft('främmande')).toBeNull();
    expect(readToolDraft(id)?.kind).toBe('diary');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31 * 60_000);
    expect(readToolDraft(id)).toBeNull();
    expect(
      readToolDraft(storeToolDraft({ kind: 'hatching', species: 'duck', startDate: '2026-02-29' }))
    ).toBeNull();
  });
});
