import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '@/hooks/useTheme';

const { readPreferences, updatePreferences } = vi.hoisted(() => ({
  readPreferences: vi.fn(),
  updatePreferences: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'theme-user' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: readPreferences }) }),
      update: updatePreferences,
    }),
  },
}));

function ThemeControl({ name }: { name: string }) {
  const { theme, setTheme, loaded } = useTheme();
  return <button data-testid={name} data-loaded={loaded} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme}</button>;
}

function renderControls() {
  render(<><ThemeControl name="desktop" /><ThemeControl name="mobile" /></>);
}

async function waitForLoaded() {
  await waitFor(() => {
    expect(screen.getByTestId('desktop')).toHaveAttribute('data-loaded', 'true');
    expect(screen.getByTestId('mobile')).toHaveAttribute('data-loaded', 'true');
  });
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  readPreferences.mockReset().mockResolvedValue({ data: { preferences: { theme: 'light' } } });
  updatePreferences.mockReset().mockReturnValue({ eq: () => Promise.resolve({ error: null }) });
});

afterEach(cleanup);

describe('shared theme controls', () => {
  it('updates both navigation controls and the document after either control changes the theme', async () => {
    renderControls();
    await waitForLoaded();

    fireEvent.click(screen.getByTestId('mobile'));
    expect(screen.getByTestId('desktop')).toHaveTextContent('dark');
    expect(screen.getByTestId('mobile')).toHaveTextContent('dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('u:theme-user:theme')).toBe('dark');

    fireEvent.click(screen.getByTestId('desktop'));
    expect(screen.getByTestId('desktop')).toHaveTextContent('light');
    expect(screen.getByTestId('mobile')).toHaveTextContent('light');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('follows storage changes for this user while ignoring another user’s preference', async () => {
    renderControls();
    await waitForLoaded();

    fireEvent(window, new StorageEvent('storage', { key: 'u:another-user:theme', newValue: 'dark' }));
    expect(screen.getByTestId('desktop')).toHaveTextContent('light');

    fireEvent(window, new StorageEvent('storage', { key: 'u:theme-user:theme', newValue: 'dark' }));
    expect(screen.getByTestId('desktop')).toHaveTextContent('dark');
    expect(screen.getByTestId('mobile')).toHaveTextContent('dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(updatePreferences).not.toHaveBeenCalled();
  });

  it('keeps a new selection when an earlier profile lookup resolves afterward', async () => {
    let resolveProfile!: (value: { data: { preferences: { theme: string } } }) => void;
    readPreferences.mockReturnValue(new Promise((resolve) => { resolveProfile = resolve; }));
    renderControls();

    fireEvent.click(screen.getByTestId('mobile'));
    await act(async () => { resolveProfile({ data: { preferences: { theme: 'light' } } }); });
    await waitForLoaded();

    expect(screen.getByTestId('desktop')).toHaveTextContent('dark');
    expect(screen.getByTestId('mobile')).toHaveTextContent('dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(updatePreferences).toHaveBeenCalledWith({ preferences: { theme: 'dark' } });
  });
});
