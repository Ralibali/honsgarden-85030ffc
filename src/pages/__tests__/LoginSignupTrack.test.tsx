import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { api } from '@/lib/api';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { resetSignupTrackingForTests } from '@/lib/analytics';

const login = vi.fn();
const register = vi.fn();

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
  supabase: {
    rpc: vi.fn(),
    auth: { resetPasswordForEmail: vi.fn(), resend: vi.fn() },
  },
}));
vi.mock('@/components/GoogleAuthButton', () => ({
  default: () => <div data-testid="google-auth" />,
  AuthDivider: () => <div />,
}));
vi.mock('@/components/AppleAuthButton', () => ({
  default: () => <div data-testid="apple-auth" />,
}));
vi.mock('@/components/CountrySelect', () => ({
  CountrySelect: () => <div data-testid="country-select" />,
}));

import Login from '@/pages/Login';

const CREATED = '2026-08-28T16:00:00.000Z';

function newEmailUser() {
  return {
    id: 'user-register-1',
    created_at: CREATED,
    last_sign_in_at: null,
    identities: [{ provider: 'email', created_at: CREATED, last_sign_in_at: null }],
  };
}

function renderLogin(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<p>Din hönsgård</p>} />
        <Route path="/app/hens" element={<p>Flockdialogen</p>} />
        <Route path="/app/dagbok" element={<p>Din dagbok</p>} />
      </Routes>
      <LeaveLogin />
    </MemoryRouter>,
  );
}

function LeaveLogin() {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/app/dagbok')}>Öppna annan vy</button>;
}

function signupCalls(plausible: ReturnType<typeof vi.fn>) {
  return plausible.mock.calls.filter((call) => call[0] === 'Signup Completed');
}

describe('Login – Signup fires only when an account is created', () => {
  const plausible = vi.fn();

  beforeEach(() => {
    resetSignupTrackingForTests();
    localStorage.clear();
    sessionStorage.clear();
    login.mockReset();
    register.mockReset();
    plausible.mockReset();
    vi.mocked(toast).mockClear();
    window.analyticsEvent = plausible;
    login.mockResolvedValue(undefined);
    register.mockResolvedValue({ user: newEmailUser(), session: null });
    vi.mocked(supabase.auth.resetPasswordForEmail).mockReset().mockResolvedValue({ data: {}, error: null });
    vi.mocked(supabase.auth.resend).mockReset().mockResolvedValue({ data: { user: null, session: null }, error: null });
    vi.mocked(api.updateCoopSettings).mockReset();
  });

  afterEach(() => {
    resetSignupTrackingForTests();
    localStorage.clear();
    delete window.analyticsEvent;
  });

  it('fires Signup Completed once after a successful email register', async () => {
    renderLogin('/login?mode=register');

    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByLabelText(/Jag godkänner/));

    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));

    await waitFor(() => {
      expect(register).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(signupCalls(plausible)).toHaveLength(1);
    });
    expect(plausible).toHaveBeenCalledWith('Signup Completed', {
      props: { source: 'signup_form' },
    });
    expect(plausible.mock.calls.filter(call => call[0] === 'Signup Started')).toHaveLength(1);
  });

  it('distinguishes opening the form from a validated signup submission', async () => {
    renderLogin('/login?mode=register&source=blog_inline');
    await waitFor(() => expect(plausible).toHaveBeenCalledWith('Signup Form Viewed', {
      props: { source: 'blog_inline' },
    }));
    expect(plausible.mock.calls.filter(call => call[0] === 'Signup Started')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));
    expect(register).not.toHaveBeenCalled();
    expect(plausible.mock.calls.filter(call => call[0] === 'Signup Started')).toHaveLength(0);
  });

  it('does not fire Signup Completed on a successful email login', async () => {
    renderLogin('/login?mode=login');

    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByRole('button', { name: /Logga in/i }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledTimes(1);
    });
    expect(signupCalls(plausible)).toHaveLength(0);
  });

  it('takes an auto-confirmed new member directly into the app', async () => {
    register.mockResolvedValue({ user: newEmailUser(), session: { access_token: 'test-session' } });
    renderLogin('/login?mode=register');
    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByLabelText(/Jag godkänner/));
    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));
    expect(await screen.findByText('Din hönsgård')).toBeInTheDocument();
    expect(signupCalls(plausible)).toHaveLength(1);
  });

  it.each(['confirmation', 'existing account'])('explains the next step without claiming success for %s without a session', async (kind) => {
    const user = newEmailUser();
    register.mockResolvedValue({ user: kind === 'confirmation' ? user : { ...user, identities: [] }, session: null });
    renderLogin('/login?mode=register');
    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByLabelText(/Jag godkänner/));
    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));
    expect(await screen.findByRole('status')).toHaveTextContent('Kontrollera din inkorg');
    expect(screen.getByLabelText('Lösenord')).toHaveValue('');
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Konto skapat!' }));
    expect(signupCalls(plausible)).toHaveLength(kind === 'confirmation' ? 1 : 0);
  });

  it('does not fire Signup Completed when register fails or no account was created', async () => {
    register.mockRejectedValueOnce(new Error('Registrering misslyckades'));
    renderLogin('/login?mode=register');

    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByLabelText(/Jag godkänner/));
    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));

    await waitFor(() => {
      expect(register).toHaveBeenCalledTimes(1);
    });
    expect(signupCalls(plausible)).toHaveLength(0);

    expect(plausible).toHaveBeenCalledWith('Signup Error', {
      props: { source: 'signup_form', reason: 'request_failed' },
    });

    register.mockResolvedValueOnce({
      user: { id: 'existing', created_at: CREATED, identities: [] },
      session: null,
    });
    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));

    await waitFor(() => {
      expect(register).toHaveBeenCalledTimes(2);
    });
    expect(signupCalls(plausible)).toHaveLength(0);
  });

  it('returns an email login to its requested app page', async () => {
    renderLogin('/login?mode=login&returnTo=%2Fapp%2Fhens%3Fcreate%3Dhen');
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByRole('button', { name: /Logga in/i }));
    expect(await screen.findByText('Flockdialogen')).toBeInTheDocument();
  });

  it('does not navigate again when a legacy profile update finishes after leaving Login', async () => {
    let complete!: () => void;
    vi.mocked(api.updateCoopSettings).mockImplementation(() => new Promise(resolve => { complete = () => resolve({} as never); }));
    localStorage.setItem('pending_postal_code', '12345');
    renderLogin('/login?mode=login&returnTo=/app/hens');
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByRole('button', { name: /Logga in/i }));
    await waitFor(() => expect(api.updateCoopSettings).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Öppna annan vy' }));
    complete();
    await waitFor(() => expect(localStorage.getItem('pending_postal_code')).toBeNull());
    expect(screen.getByText('Din dagbok')).toBeInTheDocument();
  });

  it('keeps a failed password-link request visible and lets the form retry', async () => {
    vi.mocked(supabase.auth.resetPasswordForEmail).mockResolvedValueOnce({ data: null, error: { message: 'Rejected' } } as never);
    renderLogin('/login?mode=forgot');
    const input = screen.getByLabelText('E-post');
    fireEvent.change(input, { target: { value: 'ada@example.se' } });
    expect(input).toHaveAttribute('required');
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Länken kunde inte skickas');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(input).toHaveValue('ada@example.se');
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByRole('status')).toHaveTextContent('Om adressen hör till ett konto');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledTimes(2);
  });

  it('only resends confirmation after an explicit form submission', async () => {
    renderLogin('/login?mode=confirm');
    expect(supabase.auth.resend).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.click(screen.getByRole('button', { name: 'Skicka bekräftelselänk' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Om adressen behöver bekräftas');
    expect(supabase.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ada@example.se', options: { emailRedirectTo: 'https://honsgarden.se/auth/confirm' } });
  });
});

describe('Login i mobilappen', () => {
  beforeEach(() => {
    register.mockReset();
    register.mockResolvedValue({ user: newEmailUser(), session: null });
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  });

  afterEach(() => vi.restoreAllMocks());

  it('skapar kontot med svenska uppgifter utan att fråga om land', async () => {
    renderLogin('/login?mode=register');
    expect(screen.queryByTestId('country-select')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'ada@example.se' } });
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'hemligt12' } });
    fireEvent.click(screen.getByLabelText(/Jag godkänner/));
    fireEvent.click(screen.getByRole('button', { name: /Skapa konto/i }));

    await waitFor(() => expect(register).toHaveBeenCalledTimes(1));
    expect(register.mock.calls[0][3]).toMatchObject({
      country_code: 'SE',
      language_code: 'sv',
      locale: 'sv-SE',
      currency_code: 'SEK',
      measurement_system: 'metric',
      temperature_unit: 'C',
    });
  });
});
