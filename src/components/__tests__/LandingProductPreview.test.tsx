import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LandingProductPreview from '@/components/landing/LandingProductPreview';
import LandingHeroV3 from '@/components/landing/LandingHeroV3';

const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => track(...args) }));

function selectTab(name: string) {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false });
}

afterEach(() => vi.restoreAllMocks());
beforeEach(() => track.mockClear());

describe('startsidan kan provas med isolerade exempeldata', () => {
  it('flyttar fokus från hero till aktiv provfunktion utan att byta flik eller återställa exemplet', () => {
    render(<LandingHeroV3 />);
    const tryDemo = screen.getByRole('link', { name: 'Prova direkt' });
    tryDemo.addEventListener('click', (event) => event.preventDefault());
    tryDemo.focus();
    fireEvent.click(tryDemo);
    const add = screen.getByRole('button', { name: 'Lägg till ett ägg i exemplet' });
    expect(add).toHaveFocus();
    fireEvent.click(add);

    selectTab('Min flock');
    fireEvent.click(screen.getByRole('button', { name: 'Doris Maran' }));
    tryDemo.focus();
    fireEvent.click(tryDemo);
    expect(screen.getByRole('tab', { name: 'Min flock', selected: true })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Doris' })).toBeVisible();

    selectTab('Agdas äggbod');
    fireEvent.change(screen.getByLabelText('Antal kartor i exemplet'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Visa bokningsexempel' }));
    tryDemo.focus();
    fireEvent.click(tryDemo);
    expect(screen.getByRole('tab', { name: 'Agdas äggbod', selected: true })).toHaveFocus();
    expect(screen.getByText('2 kartor · 24 ägg · 120 kr')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Markera betald i exemplet' })).toBeVisible();

    selectTab('Ägglogg');
    expect(screen.getByTestId('preview-egg-count')).toHaveTextContent('3');
    const addAgain = screen.getByRole('button', { name: 'Lägg till ett ägg i exemplet' });
    for (let count = 3; count < 99; count += 1) fireEvent.click(addAgain);
    expect(addAgain).toBeDisabled();
    tryDemo.focus();
    fireEvent.click(tryDemo);
    expect(screen.getByRole('tab', { name: 'Ägglogg', selected: true })).toHaveFocus();
    expect(screen.getByTestId('preview-egg-count')).toHaveTextContent('99');
  });

  it('behåller äggantal vid flikbyte och låter inte räknaren bli negativ', () => {
    render(<LandingProductPreview />);
    fireEvent.click(screen.getByRole('button', { name: 'Lägg till ett ägg i exemplet' }));
    expect(screen.getByTestId('preview-egg-count')).toHaveTextContent('3');
    expect(screen.getByRole('status')).toHaveTextContent('3 ägg i exemplet');
    selectTab('Min flock');
    fireEvent.click(screen.getByRole('button', { name: 'Doris Maran' }));
    expect(screen.getByRole('heading', { name: 'Doris' })).toBeVisible();
    selectTab('Ägglogg');
    expect(screen.getByTestId('preview-egg-count')).toHaveTextContent('3');
    const remove = screen.getByRole('button', { name: 'Ta bort ett ägg i exemplet' });
    for (let count = 0; count < 4; count += 1) fireEvent.click(remove);
    expect(screen.getByTestId('preview-egg-count')).toHaveTextContent('0');
    expect(remove).toBeDisabled();
  });

  it('visar bokning, manuell betalstatus och hämtning utan att anropa eller lagra något', () => {
    const request = vi.spyOn(globalThis, 'fetch');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    render(<LandingProductPreview />);
    selectTab('Agdas äggbod');
    fireEvent.change(screen.getByLabelText('Antal kartor i exemplet'), { target: { value: '2' } });
    const action = screen.getByRole('button', { name: 'Visa bokningsexempel' });
    action.focus();
    fireEvent.click(action);
    expect(screen.getByText('2 kartor · 24 ägg · 120 kr')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Ingen bokning skickas');
    expect(screen.getByRole('button', { name: 'Markera betald i exemplet' })).toBe(action);
    expect(action).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Markera betald i exemplet' }));
    expect(screen.getByRole('status')).toHaveTextContent('Ingen betalning görs');
    expect(screen.getByRole('button', { name: 'Markera hämtad i exemplet' })).toBe(action);
    expect(action).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Markera hämtad i exemplet' }));
    expect(screen.getByRole('button', { name: 'Prova en ny exempelbokning' })).toBe(action);
    expect(action).toHaveFocus();
    const statuses = within(screen.getByRole('list', { name: 'Exempelbokningens status' }));
    expect(statuses.getAllByRole('listitem').every((item) => item.textContent?.includes(': klart'))).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Prova köparens säljsida' })).toHaveAttribute('href', '/s/bergs-agg');
  });

  it('återställer alla provvärden utan att flytta besökaren från vald flik', () => {
    render(<LandingProductPreview />);
    fireEvent.click(screen.getByRole('button', { name: 'Lägg till ett ägg i exemplet' }));
    selectTab('Agdas äggbod');
    fireEvent.change(screen.getByLabelText('Antal kartor i exemplet'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Visa bokningsexempel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Börja om' }));
    expect(screen.getByRole('tab', { name: 'Agdas äggbod' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Antal kartor i exemplet')).toHaveValue('1');
    expect(screen.getByRole('button', { name: 'Visa bokningsexempel' })).toBeVisible();
    selectTab('Ägglogg');
    expect(screen.getByTestId('preview-egg-count')).toHaveTextContent('2');
  });

  it('mäter verkliga provklick en gång per funktion och behåller källan till registreringen', () => {
    render(<LandingProductPreview />);
    expect(track).not.toHaveBeenCalled();
    const add = screen.getByRole('button', { name: 'Lägg till ett ägg i exemplet' });
    fireEvent.click(add);
    fireEvent.click(add);
    fireEvent.click(screen.getByRole('button', { name: 'Börja om' }));
    fireEvent.click(add);
    selectTab('Agdas äggbod');
    fireEvent.click(screen.getByRole('button', { name: 'Visa bokningsexempel' }));
    const signup = screen.getByRole('link', { name: 'Skapa min hönsgård' });
    expect(signup).toHaveAttribute('href', '/login?mode=register&source=landing_preview');
    signup.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(signup);
    fireEvent.click(signup);
    expect(track.mock.calls).toEqual([
      ['Demo Opened', { source: 'landing_preview' }],
      ['Demo Feature Used', { feature: 'egg_log', source: 'landing_preview' }],
      ['Demo Feature Used', { feature: 'egg_sales', source: 'landing_preview' }],
      ['CTA Register Clicked', { source: 'landing_preview' }],
      ['Demo To Signup', { source: 'landing_preview', feature: 'egg_sales' }],
    ]);
  });
});
