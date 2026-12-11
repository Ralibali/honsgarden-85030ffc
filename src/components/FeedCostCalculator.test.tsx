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
