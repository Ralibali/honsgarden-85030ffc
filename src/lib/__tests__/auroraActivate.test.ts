// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeAuroraActivateState,
  isAuroraDismissed,
  setAuroraDismissed,
  claimAuroraViewed,
  claimAuroraStepCompleted,
  claimAuroraCompleted,
} from '../auroraActivate';
import { loggedDaySet } from '../logStreak';

const empty = { flocksCount: 0, hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 };

beforeEach(() => window.localStorage.clear());

describe('Aurora Activate: onboardingstatus från verklig data', () => {
  it('visar fyra grundsteg och gör ekonomi frivillig', () => {
    expect(computeAuroraActivateState(empty)).toMatchObject({
      doneCount: 0, totalSteps: 4, progress: 0, allDone: false, nextStepKey: 'flock',
    });
  });

  it('räknar första flock, höna och ägg utan att räkna ett besök som klart', () => {
    const s = computeAuroraActivateState({ flocksCount: 1, hensCount: 1, loggedDaysCount: 1, feedRecordsCount: 0 });
    expect(s.doneCount).toBe(3);
    expect(s.progress).toBe(75);
    expect(s.nextStepKey).toBe('insights');
    expect(s.steps.find((step) => step.key === 'insights')?.done).toBe(false);
  });

  it('skiljer tidiga registreringar från tillräcklig data för insikter', () => {
    const rows = Array.from({ length: 7 }, () => ({ date: '2026-12-01', count: 1 }));
    const s = computeAuroraActivateState({ ...empty, loggedDaysCount: loggedDaySet(rows, '2026-12-09').size });
    expect(s.steps.find(step => step.key === 'insights')?.done).toBe(false);
    const days = Array.from({ length: 7 }, (_, index) => ({ date: `2026-12-0${index + 1}`, count: 0 }));
    expect(computeAuroraActivateState({ ...empty, loggedDaysCount: loggedDaySet(days, '2026-12-09').size }).steps.find(step => step.key === 'insights')?.done).toBe(true);
  });

  it('hanterar helt slutförd introduktion', () => {
    const s = computeAuroraActivateState({ flocksCount: 1, hensCount: 2, loggedDaysCount: 7, feedRecordsCount: 0 });
    expect(s).toMatchObject({ doneCount: 4, progress: 100, allDone: true, nextStepKey: null });
    expect(s.steps.find(step => step.key === 'feed')).toMatchObject({ done: false, optional: true });
  });
});

describe('Aurora Activate: personlig dismiss och deduplicering', () => {
  it('kan döljas och återöppnas per inloggad användare', () => {
    setAuroraDismissed('user-a', true);
    expect(isAuroraDismissed('user-a')).toBe(true);
    expect(isAuroraDismissed('user-b')).toBe(false);
    setAuroraDismissed('user-a', false);
    expect(isAuroraDismissed('user-a')).toBe(false);
  });

  it('spårar guiden en gång per användare', () => {
    expect(claimAuroraViewed('user-a')).toBe(true);
    expect(claimAuroraViewed('user-a')).toBe(false);
    expect(claimAuroraViewed('user-b')).toBe(true);
  });

  it('spårar varje faktiskt slutfört steg bara en gång', () => {
    expect(claimAuroraStepCompleted('user-a', 'flock')).toBe(true);
    expect(claimAuroraStepCompleted('user-a', 'flock')).toBe(false);
    expect(claimAuroraStepCompleted('user-a', 'egg')).toBe(true);
  });

  it('spårar slutförandet en gång och ignorerar gästanvändare', () => {
    expect(claimAuroraCompleted(null)).toBe(false);
    expect(claimAuroraCompleted('user-a')).toBe(true);
    expect(claimAuroraCompleted('user-a')).toBe(false);
  });
});
