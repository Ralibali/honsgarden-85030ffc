import { expect, it, vi } from 'vitest';
import { feedbackTap, isSoundEnabled, setSoundEnabled } from '@/lib/feedback';
import { checkPersonalRecords } from '@/lib/personalRecords';

it('can finish post-save feedback when the browser blocks local storage', () => {
  const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Storage is blocked', 'SecurityError');
  });
  try {
    expect(isSoundEnabled()).toBe(false);
    expect(() => setSoundEnabled(true)).not.toThrow();
    expect(() => feedbackTap()).not.toThrow();
    const history = [{ date: '2026-12-01', count: 1 }, { date: '2026-12-02', count: 2 }];
    expect(checkPersonalRecords('member', history, '2026-12-02')).toContainEqual({
      type: 'day', value: 2, previous: 1, isNew: true,
    });
  } finally {
    storage.mockRestore();
  }
});
