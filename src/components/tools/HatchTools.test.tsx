import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HatchCalculator from '@/pages/HatchCalculator';
import HatchTools from '@/pages/HatchTools';
import { readToolDraft } from '@/lib/tools/resultDraft';

vi.mock('@/components/LandingNavbar', () => ({ default: () => null }));
vi.mock('@/components/LandingFooter', () => ({ default: () => <footer>Verktygens sidfot</footer> }));
vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function DraftTarget() {
  const { search } = useLocation();
  const draft = readToolDraft(new URLSearchParams(search).get('draft'));
  return (
    <div data-testid="target" data-search={search}>
      {JSON.stringify(draft)}
    </div>
  );
}

async function calendar() {
  render(
    <MemoryRouter
      initialEntries={['/verktyg/klackningskalkylator']}
      future={{ v7_startTransition: false, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/verktyg/klackningskalkylator" element={<HatchCalculator />} />
        <Route path="/verktyg/klackningsprotokoll" element={<HatchTools tool="klackningsprotokoll" />} />
        <Route path="/app/avel" element={<DraftTarget />} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText('Verktygens sidfot');
  fireEvent.change(screen.getByLabelText('När lades äggen till ruvning?'), {
    target: { value: '2026-12-19' },
  });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'muscovy' } });
  fireEvent.click(screen.getByRole('button', { name: 'Räkna ut tidplan' }));
}

describe('publik ruvningskalender', () => {
  it('tar med valt startdatum och art till inloggat utkast utan att lägga uppgifter i URL:en', async () => {
    await calendar();
    expect(screen.getByText('2027-01-23 – 2027-01-25')).toBeInTheDocument();
    expect(screen.queryByText('Första lysningen')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Följ min kull'));
    const target = screen.getByTestId('target');
    expect(JSON.parse(target.textContent!)).toEqual({
      kind: 'hatching',
      species: 'muscovy',
      startDate: '2026-12-19',
    });
    expect(target.dataset.search).not.toMatch(/2026-12-19|muscovy/);
  });

  it('fyller i ett datum per dag i utskriften och byter art utan gamla datum', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    await calendar();
    fireEvent.click(screen.getByText('Skapa protokoll'));
    fireEvent.change(screen.getByLabelText('Antal ägg'), { target: { value: '8' } });
    expect(document.querySelectorAll('.hg-protocol tbody tr')).toHaveLength(38);
    expect(document.querySelector('.hg-protocol')).toHaveTextContent('2027-01-25');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'chicken' } });
    expect(document.querySelectorAll('.hg-protocol tbody tr')).toHaveLength(22);
    expect(document.querySelector('.hg-protocol')).not.toHaveTextContent('2027-01-25');
    fireEvent.click(screen.getByRole('button', { name: 'Skriv ut eller spara som PDF' }));
    expect(print).toHaveBeenCalledOnce();
  });
});
