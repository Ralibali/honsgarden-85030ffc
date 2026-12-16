import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ShareButtons from '../ShareButtons';

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

describe('ShareButtons with package-independent social icons', () => {
  it('preserves encoded share destinations and safe external links', () => {
    const url = 'https://honsgarden.se/blogg/agg?x=1&y=2';
    render(<ShareButtons url={url} title="Ägg & höns" />);
    const facebook = screen.getByRole('link', { name: 'Dela på Facebook' });
    expect(new URL(facebook.getAttribute('href')!).searchParams.get('u')).toBe(url);
    expect(facebook).toHaveAttribute('rel', 'noopener noreferrer');
    const pinterest = screen.getByRole('link', { name: 'Dela på Pinterest' });
    expect(new URL(pinterest.getAttribute('href')!).searchParams.get('description')).toBe('Ägg & höns');
  });

  it('copies the original URL', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      render(<ShareButtons url="https://honsgarden.se/" title="Hönsgården" />);
      fireEvent.click(screen.getByRole('button', { name: 'Kopiera länk' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://honsgarden.se/'));
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });
});
