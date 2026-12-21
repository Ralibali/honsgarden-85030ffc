import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from '@/components/ProtectedRoute';
import { loginDestination, pendingAuthDestination, rememberAuthDestination } from '@/lib/authDestination';

const auth = vi.hoisted(() => ({ isAuthenticated: false, loading: false }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));

function CurrentLocation() { const location = useLocation(); return <output>{location.pathname + location.search + location.hash}</output>; }
function mount(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/app/*" element={<ProtectedRoute><p>Min gård</p></ProtectedRoute>} />
    <Route path="/login" element={<p>Inloggning</p>} />
  </Routes><CurrentLocation /></MemoryRouter>);
}

beforeEach(() => { sessionStorage.clear(); auth.isAuthenticated = false; auth.loading = false; });

describe('protected journey return', () => {
  it('carries a deep link into login', async () => {
    mount('/app/hens?create=hen#form');
    await screen.findByText('Inloggning');
    const location = screen.getByRole('status').textContent!;
    expect(new URL(location, 'https://test.invalid').searchParams.get('returnTo')).toBe('/app/hens?create=hen#form');
  });

  it('preserves a shared community thread through the login return path', async () => {
    const path = '/app/community?post=10000000-0000-4000-8000-000000000001';
    mount(path);
    await screen.findByText('Inloggning');
    const location = screen.getByRole('status').textContent!;
    const loginParams = new URL(location, 'https://test.invalid').searchParams;
    expect(loginParams.get('returnTo')).toBe(path);
    expect(loginDestination(loginParams)).toBe(path);
  });

  it('consumes OAuth intent only after authentication at the existing callback', async () => {
    auth.isAuthenticated = true;
    rememberAuthDestination('/app/hens?create=hen');
    mount('/app');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('/app/hens?create=hen'));
    expect(pendingAuthDestination()).toBeNull();
  });

  it('does not override an explicit destination or leave stale intent for later', async () => {
    auth.isAuthenticated = true;
    rememberAuthDestination('/app/hens');
    mount('/app/premium?plan=plus_monthly');
    expect(await screen.findByText('Min gård')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('/app/premium?plan=plus_monthly');
    expect(pendingAuthDestination()).toBeNull();
  });
});
