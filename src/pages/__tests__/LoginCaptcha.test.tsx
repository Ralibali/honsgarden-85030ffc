import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { authCaptchaSiteKey, captchaOptions } from '@/lib/authCaptcha';

const login = vi.fn();
const register = vi.fn();
const appleProps = vi.fn();

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    login: (...args: unknown[]) => login(...args),
    register: (...args: unknown[]) => register(...args),
    isAuthenticated: false,
    loading: false,
  }),
}));
vi.mock('@/hooks/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { updateCoopSettings: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn(), auth: { resetPasswordForEmail: vi.fn(async () => ({ error: null })), resend: vi.fn(async () => ({ error: null })) } },
}));
vi.mock('@/components/GoogleAuthButton', () => ({ default: () => <div />, AuthDivider: () => <div /> }));
vi.mock('@/components/AppleAuthButton', () => ({
  default: (props: Record<string, unknown>) => { appleProps(props); return <div data-testid="apple-auth" />; },
}));
vi.mock('@/components/CountrySelect', () => ({ CountrySelect: () => <div /> }));

import Login from '@/pages/Login';

function renderLogin(mode: string) {
  return render(
    <MemoryRouter initialEntries={[`/login?mode=${mode}`]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<p>Appen</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function signIn() {
  fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'hona@example.test' } });
  fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt-123' } });
  fireEvent.click(screen.getByRole('button', { name: /Logga in/ }));
}

const turnstileScripts = () => [...document.querySelectorAll('script')].filter((s) => s.src.includes('challenges.cloudflare.com'));

beforeEach(() => {
  login.mockReset().mockResolvedValue(undefined);
  register.mockReset();
  appleProps.mockReset();
  vi.mocked(supabase.auth.resetPasswordForEmail).mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete window.turnstile;
  turnstileScripts().forEach((s) => s.remove());
});

describe('authCaptchaSiteKey', () => {
  it('is off unless the flag is true and a site key is set', () => {
    expect(authCaptchaSiteKey({})).toBeNull();
    expect(authCaptchaSiteKey({ VITE_TURNSTILE_SITE_KEY: 'key' })).toBeNull();
    expect(authCaptchaSiteKey({ VITE_AUTH_CAPTCHA_ENABLED: 'false', VITE_TURNSTILE_SITE_KEY: 'key' })).toBeNull();
    expect(authCaptchaSiteKey({ VITE_AUTH_CAPTCHA_ENABLED: 'true', VITE_TURNSTILE_SITE_KEY: ' ' })).toBeNull();
    expect(authCaptchaSiteKey({ VITE_AUTH_CAPTCHA_ENABLED: 'true', VITE_TURNSTILE_SITE_KEY: ' key ' })).toBe('key');
  });

  it('adds a token to Auth options only when there is one', () => {
    expect(captchaOptions(null)).toEqual({});
    expect(captchaOptions('t')).toEqual({ captchaToken: 't' });
  });
});

describe('login without CAPTCHA (default)', () => {
  it('signs in as before and loads no third-party script', async () => {
    renderLogin('login');
    await signIn();
    await waitFor(() => expect(login).toHaveBeenCalledWith('hona@example.test', 'hemligt-123', null));
    expect(turnstileScripts()).toHaveLength(0);
    expect(appleProps).toHaveBeenLastCalledWith(expect.objectContaining({ captchaRequired: false }));
  });
});

describe('login with CAPTCHA enabled', () => {
  let solve: (token: string) => void;
  const reset = vi.fn();

  beforeEach(() => {
    vi.stubEnv('VITE_AUTH_CAPTCHA_ENABLED', 'true');
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
    reset.mockReset();
    window.turnstile = {
      render: vi.fn((_el: HTMLElement, options: Record<string, unknown>) => {
        solve = (token) => (options.callback as (t: string) => void)(token);
        expect(options.sitekey).toBe('site-key');
        return 'widget-1';
      }),
      reset,
      remove: vi.fn(),
    };
  });

  it('waits for the check, sends its token and asks for a new one afterwards', async () => {
    renderLogin('login');
    const submit = screen.getByRole('button', { name: /Logga in/ });
    expect(submit).toBeDisabled();
    await waitFor(() => expect(window.turnstile!.render).toHaveBeenCalled());
    act(() => solve('token-1'));
    await waitFor(() => expect(submit).toBeEnabled());
    expect(appleProps).toHaveBeenLastCalledWith(expect.objectContaining({ captchaRequired: true, captchaToken: 'token-1' }));

    login.mockRejectedValueOnce(new Error('Invalid login credentials'));
    await signIn();
    await waitFor(() => expect(login).toHaveBeenCalledWith('hona@example.test', 'hemligt-123', 'token-1'));
    await waitFor(() => expect(reset).toHaveBeenCalledWith('widget-1'));
    expect(submit).toBeDisabled();
  });

  it('sends the token with a password reset request', async () => {
    renderLogin('forgot');
    await waitFor(() => expect(window.turnstile!.render).toHaveBeenCalled());
    act(() => solve('token-2'));
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'hona@example.test' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Skicka återställningslänk' }));
    await waitFor(() => expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith(
      'hona@example.test', expect.objectContaining({ captchaToken: 'token-2' }),
    ));
  });
});
