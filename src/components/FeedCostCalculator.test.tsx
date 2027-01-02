import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import FeedCostCalculator from './FeedCostCalculator';

afterEach(cleanup);

it('keeps the flock quantity available when the bag price or weight is missing', () => {
  render(<FeedCostCalculator />);
  const result = screen.getByRole('status');
  expect(result).toHaveTextContent('575 g foder per dag för flocken');
  expect(result).toHaveTextContent('17,25 kg');
  expect(result).toHaveTextContent('172,5 kr');

  fireEvent.change(screen.getByLabelText('Säckens pris (kr)'), { target: { value: '' } });
  expect(result).toHaveTextContent('17,25 kg');
  expect(result).not.toHaveTextContent('172,5 kr');
  fireEvent.change(screen.getByLabelText('Säckens pris (kr)'), { target: { value: '0' } });
  expect(result).toHaveTextContent('0 kr på 30 dagar');
  fireEvent.change(screen.getByLabelText('Säckens vikt (kg)'), { target: { value: '' } });
  expect(result).toHaveTextContent('575 g foder per dag');
  expect(result).not.toHaveTextContent('0 kr');

  fireEvent.change(screen.getByLabelText('Antal värphönor'), { target: { value: '1.5' } });
  expect(result).not.toHaveTextContent('kg');
  expect(result).toHaveTextContent('heltal');
});

it('visar endast foder per ägg för en komplett beräkning och avrundar först på slutet', () => {
  render(<FeedCostCalculator />);
  const result = screen.getByRole('status');
  const eggs = screen.getByLabelText(/Antal ägg/);
  const change = (value: string) => fireEvent.change(eggs, { target: { value } });
  expect(result).not.toHaveTextContent('kr per ägg');
  change('100');
  expect(result).toHaveTextContent('1,73 kr per ägg');
  change('50');
  expect(result).toHaveTextContent('3,45 kr per ägg');
  change('0');
  expect(result).toHaveTextContent('inga ägg');
  for (const invalid of ['-1', '1.5', '0', '']) {
    change(invalid);
    expect(result).not.toHaveTextContent(/kr per ägg|NaN|Infinity|∞/);
    expect(result).toHaveTextContent('172,5 kr');
  }
  change('100');
  fireEvent.change(screen.getByLabelText('Säckens pris (kr)'), { target: { value: '' } });
  expect(result).not.toHaveTextContent('kr per ägg');
  expect(screen.queryByRole('button', { name: 'Spara i min flock' })).toBeNull();
});
