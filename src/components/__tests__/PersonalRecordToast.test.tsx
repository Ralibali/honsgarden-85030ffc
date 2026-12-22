import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import PersonalRecordToast from '@/components/PersonalRecordToast';

const mocks = vi.hoisted(() => ({ native: false }));
vi.mock('@/lib/nativePlatform', () => ({ isNativePlatform: () => mocks.native }));

const record = { id: 'r1', title: 'Flest ägg på en dag', subtitle: 'Nytt rekord', value: 12, unit: 'ägg' };
const show = () => render(<PersonalRecordToast record={record} onDone={() => {}} />);

describe('PersonalRecordToast', () => {
  beforeEach(() => { mocks.native = false; });
  afterEach(() => vi.restoreAllMocks());

  it('erbjuder både delning och nedladdning på webben', () => {
    show();
    expect(screen.getByRole('button', { name: 'Dela ditt rekord' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ladda ner bild' })).toBeInTheDocument();
  });

  it('erbjuder bara delning i appen, där nedladdning inte sparar något', () => {
    mocks.native = true;
    show();
    expect(screen.getByRole('button', { name: 'Dela ditt rekord' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ladda ner bild' })).not.toBeInTheDocument();
  });
});
