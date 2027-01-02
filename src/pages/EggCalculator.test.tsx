import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EggCalculator from './EggCalculator';

vi.mock('@/hooks/useSeo', () => ({ useSeo: () => undefined }));
vi.mock('@/components/LandingNavbar', () => ({ default: () => null }));
// Kalkylen ska kunna prövas utloggad utan en ansluten databas.
vi.mock('@/hooks/useAuth', () => ({ usePublicAuth: () => ({ user: null, loading: false }) }));
vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('@/components/NewsletterSignup', () => ({ default: () => null }));

function mount() {
  render(<MemoryRouter><EggCalculator /></MemoryRouter>);
  return screen.getByText('Kostnad per ägg').parentElement;
}

it('skiljer utebliven värpning från en verklig kostnad på noll kronor per ägg', () => {
  const unitCost = mount();
  const eggs = screen.getByLabelText('Ägg per höna/vecka');
  expect(unitCost).toHaveTextContent('3.70 kr');

  fireEvent.change(eggs, { target: { value: '0' } });
  expect(unitCost).toHaveTextContent('Utan ägg går det inte att räkna ut ett styckpris.');
  expect(unitCost).not.toHaveTextContent('0.00 kr');
  expect(screen.getByText('Total kostnad/mån').parentElement).toHaveTextContent('400 kr');

  fireEvent.change(screen.getByLabelText('Foderkostnad (kr/mån)'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('Övriga kostnader (kr/mån)'), { target: { value: '0' } });
  expect(unitCost).not.toHaveTextContent('0.00 kr');
  fireEvent.change(eggs, { target: { value: '5' } });
  expect(unitCost).toHaveTextContent('0.00 kr');
  expect(unitCost).not.toHaveTextContent('Utan ägg');
});

it('visar inget oändligt styckpris för ett extremt litet antal ägg', () => {
  const unitCost = mount();
  fireEvent.change(screen.getByLabelText('Ägg per höna/vecka'), { target: { value: '1e-310' } });
  expect(unitCost).not.toHaveTextContent(/Infinity|NaN/);
  expect(unitCost).toHaveTextContent('Kontrollera antalet ägg.');
});
