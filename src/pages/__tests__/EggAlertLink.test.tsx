import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EggAlertLink from '@/pages/EggAlertLink';
import { matchRoute } from '@/lib/routeInventory.mjs';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

const open = (query: string) => render(<MemoryRouter initialEntries={[`/karta/agglarm${query}`]}><EggAlertLink /></MemoryRouter>);

describe('länkarna i äggnotisernas mejl', () => {
  beforeEach(() => { rpc.mockReset(); });

  it('leder adressen i redan skickade mejl till sidan', () => {
    expect(matchRoute('/functions/v1/public-egg-alert')).toMatchObject({ kind: 'redirect', destination: '/karta/agglarm' });
    expect(matchRoute('/karta/agglarm').kind).toBe('static');
  });

  it('bekräftar notisen och visar orten', async () => {
    rpc.mockResolvedValue({ data: { ok: true, ort_name: 'Motala' }, error: null });
    open('?action=confirm&token=abc');
    expect(await screen.findByRole('heading', { name: 'Din äggnotis är på' })).toBeInTheDocument();
    expect(screen.getByText('Motala')).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledExactlyOnceWith('confirm_public_egg_alert', { p_token: 'abc' });
  });

  it('avregistrerar, även när länken redan är använd', async () => {
    rpc.mockResolvedValue({ data: { ok: false, reason: 'invalid_token' }, error: null });
    open('?action=unsubscribe&token=abc');
    expect(await screen.findByRole('heading', { name: 'Du är avregistrerad' })).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledExactlyOnceWith('unsubscribe_public_egg_alert', { p_token: 'abc' });
  });

  it('säger till när länken inte gäller', async () => {
    rpc.mockResolvedValue({ data: { ok: false, reason: 'invalid_token' }, error: null });
    open('?action=confirm&token=fel');
    expect(await screen.findByRole('heading', { name: 'Länken gäller inte' })).toBeInTheDocument();
  });

  it('frågar inte servern utan token', async () => {
    open('?action=confirm');
    expect(await screen.findByRole('heading', { name: 'Länken gäller inte' })).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('går att försöka igen när nätet svajar', async () => {
    rpc.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { ok: true, ort_name: null }, error: null });
    open('?action=confirm&token=abc');
    fireEvent.click(await screen.findByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('heading', { name: 'Din äggnotis är på' })).toBeInTheDocument();
  });
});
