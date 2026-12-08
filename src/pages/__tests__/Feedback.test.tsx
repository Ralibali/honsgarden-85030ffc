import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import Feedback from '@/pages/Feedback';

vi.mock('@/lib/api', () => ({ api: { getUserFeedback: vi.fn() } }));

function renderLinkedCase() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: false } } });
  client.setQueryData(['user-feedback'], [earlier]);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/app/feedback?arende=linked']}><Feedback /></MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const earlier = {
  id: 'earlier', user_id: 'member', created_at: '2026-10-01', status: 'new',
  message: 'Min första fråga', admin_reply: '   ', admin_reply_at: null,
};

it('opens the linked case, refreshes its full reply and leaves keyboard focus alone on later updates', async () => {
  const reply = 'Du kan nu välja vilka ägg du lämnar ut. '.repeat(5) + 'Hör av dig om du behöver hjälp.';
  const linked = { ...earlier, id: 'linked', message: 'Hur väljer jag ägg?', status: 'resolved', admin_reply: reply, admin_reply_at: '2026-10-02' };
  vi.mocked(api.getUserFeedback).mockResolvedValue([earlier, linked]);

  const scroll = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll });
  try {
    const client = renderLinkedCase();
    const article = await screen.findByRole('article', { name: linked.message });
    await waitFor(() => expect(article).toHaveFocus());
    expect(scroll.mock.contexts[0]).toBe(article);
    expect(within(article).getByText(reply)).toBeVisible();
    expect(within(article).getByText('Hönsgården svarade')).toBeVisible();
    const unanswered = within(screen.getByRole('article', { name: earlier.message }));
    expect(unanswered.queryByText('Hönsgården svarade')).toBeNull();

    const textbox = screen.getByRole('textbox');
    textbox.focus();
    vi.mocked(api.getUserFeedback).mockResolvedValue([{ ...earlier, status: 'in_progress' }, linked]);
    await act(async () => { await client.invalidateQueries({ queryKey: ['user-feedback'] }); });
    expect(await screen.findByText('Pågår')).toBeVisible();
    expect(textbox).toHaveFocus();
    expect(scroll).toHaveBeenCalledTimes(1);
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  }
});

it('waits for current account history before reporting a missing case', async () => {
  let finish!: (rows: typeof earlier[]) => void;
  vi.mocked(api.getUserFeedback).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  renderLinkedCase();
  expect(screen.queryByRole('status')).toBeNull();
  await act(async () => finish([earlier]));
  expect(await screen.findByRole('status')).toHaveTextContent('Ärendet i länken finns inte bland dina ärenden.');
});

it('shows a retrieval error separately and retries from that message', async () => {
  vi.mocked(api.getUserFeedback).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
  renderLinkedCase();
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Det gick inte att hämta ärendet.');
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.click(within(alert).getByRole('button', { name: 'Försök igen' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Ärendet i länken finns inte bland dina ärenden.');
  expect(screen.queryByRole('alert')).toBeNull();
});
