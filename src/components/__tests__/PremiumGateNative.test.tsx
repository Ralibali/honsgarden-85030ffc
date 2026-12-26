import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { PremiumGate, PremiumNudge } from '@/components/PremiumGate';
import PlusFeatureGate from '@/components/PlusFeatureGate';

const platform = vi.hoisted(() => ({ native: true, android: false }));
vi.mock('@/lib/nativePlatform', () => ({ isNativeIos: () => platform.native, isNativeAndroid: () => platform.android }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/hooks/useTracking', () => ({ trackClick: vi.fn() }));

function Location() { return <output aria-label="Aktuell sida">{useLocation().pathname}</output>; }

describe('Native Plus invitations', () => {
  beforeEach(() => { platform.native = true; platform.android = false; });

  it('takes iOS users to Plus without promising a trial or a hardcoded price', () => {
    render(<MemoryRouter><PremiumGate blur={false} featureKey="tasks"><div>Rutiner</div></PremiumGate><Location /></MemoryRouter>);
    expect(screen.queryByText(/sju dagar|39 kr|299 kr/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Utforska Hönsgården Plus/ }));
    expect(screen.getByRole('status', { name: 'Aktuell sida' })).toHaveTextContent('/app/premium');
  });

  it('uses the same accurate offer in the inline banner and dashboard nudge', () => {
    render(<MemoryRouter><PremiumGate soft><div>Rutiner</div></PremiumGate><PremiumNudge /></MemoryRouter>);
    expect(screen.queryByText(/sju dagar|39 kr|299 kr/i)).not.toBeInTheDocument();
    expect(screen.getByText('Abonnemang via App Store')).toBeInTheDocument();
  });


  it('uses Google Play in the Android invitation', () => {
    platform.native = false;
    platform.android = true;
    render(<MemoryRouter><PremiumNudge /></MemoryRouter>);
    expect(screen.getByText('Abonnemang via Google Play')).toBeInTheDocument();
    expect(screen.queryByText(/sju dagar|39 kr|299 kr/i)).not.toBeInTheDocument();
  });

  // Nya konton får sin provperiod vid registreringen och köpet i appen har ingen.
  // Den som möter en låst funktion betalar alltså direkt.
  it('shows web prices without promising a new trial', () => {
    platform.native = false;
    render(<MemoryRouter>
      <PremiumGate blur={false}><div>Rutiner</div></PremiumGate>
      <PremiumGate soft><div>Rutiner</div></PremiumGate>
      <PremiumNudge />
      <PlusFeatureGate title="Rapporter" description="Se hur flocken mår."><div>Rapport</div></PlusFeatureGate>
    </MemoryRouter>);
    expect(screen.getAllByText('39 kr/mån eller 299 kr/år')).toHaveLength(4);
    expect(screen.queryByText(/gratis|sju dagar|provperiod/i)).not.toBeInTheDocument();
  });

  it('leaves prices to the store in the native feature gate', () => {
    render(<MemoryRouter><PlusFeatureGate title="Rapporter" description="Se hur flocken mår."><div>Rapport</div></PlusFeatureGate></MemoryRouter>);
    expect(screen.queryByText(/sju dagar|39 kr|299 kr/i)).not.toBeInTheDocument();
  });

  it.each([{ blur: true }, { preview: true }])('makes locked content inert for keyboard as well as pointer input (%j)', (props) => {
    render(<MemoryRouter><PremiumGate {...props}><button>Skyddad åtgärd</button></PremiumGate></MemoryRouter>);
    const action = screen.getByText('Skyddad åtgärd');
    expect(action.closest('[inert]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button', { name: 'Skyddad åtgärd' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Utforska Hönsgården Plus/ })).toBeVisible();
  });
});
