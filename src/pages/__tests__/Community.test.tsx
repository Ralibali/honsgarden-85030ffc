import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import Community from '@/pages/Community';

const api = vi.hoisted(() => ({
  userId: '00000000-0000-4000-8000-000000000001',
  posts: vi.fn(), post: vi.fn(), replies: vi.fn(), helpful: vi.fn(), publish: vi.fn(), mark: vi.fn(), toast: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: api.userId } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: api.toast }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), auth: { getUser: vi.fn() } } }));
vi.mock('@/lib/community', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/community')>(),
  fetchCommunityPosts: api.posts, fetchCommunityPost: api.post, fetchCommunityReplies: api.replies,
  fetchHelpfulAnswer: api.helpful, publishCommunityReply: api.publish, selectHelpfulAnswer: api.mark,
}));

const owner = '00000000-0000-4000-8000-000000000001';
const otherUser = '00000000-0000-4000-8000-000000000002';
const postId = '10000000-0000-4000-8000-000000000001';
const replyId = '20000000-0000-4000-8000-000000000001';
const requestId = '30000000-0000-4000-8000-000000000001';
const post = { id: postId, user_id: owner, title: 'Vilket strö fungerar?', content: 'Har ni provat hampaströ?', category: 'Fråga', created_at: '2026-12-14T10:00:00Z', is_pinned: false };
const reply = { id: replyId, post_id: postId, user_id: otherUser, content: 'Hampa har fungerat bra hos oss.', image_url: null, created_at: '2026-12-14T11:00:00Z' };
const deepLink = `/app/community?post=${postId}`;

function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; }
function mount(path = '/app/community') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  function App() { return <QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Location /><Community /></MemoryRouter></QueryClientProvider>; }
  return { ...render(<App />), client, App };
}
beforeEach(() => {
  vi.clearAllMocks(); api.userId = owner;
  api.posts.mockResolvedValue([{ ...post, comments: 1, likes: 0, liked: false }]);
  api.post.mockResolvedValue(post);
  api.replies.mockResolvedValue({ replies: [reply], total: 1, offset: 0 });
  api.helpful.mockResolvedValue({ available: true, answer: null });
  api.publish.mockResolvedValue(reply); api.mark.mockResolvedValue(undefined);
  vi.stubGlobal('crypto', { randomUUID: () => requestId });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('community reply threads', () => {
  it('opens the actual thread from the comment button, preserves the group and restores focus on close', async () => {
    mount('/app/community?klackvecka=2026-12-14');
    const opener = await screen.findByRole('button', { name: `Öppna svar på ${post.title}` });
    fireEvent.click(opener);
    expect(await screen.findByText(reply.content)).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(`klackvecka=2026-12-14&post=${postId}`);
    fireEvent.click(screen.getByRole('button', { name: 'Stäng' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('location')).toHaveTextContent('/app/community?klackvecka=2026-12-14');
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('opens a shared post independently of the latest feed and group', async () => {
    api.posts.mockResolvedValue([]);
    mount(`${deepLink}&klackvecka=2026-12-14`);
    expect(await screen.findByText(reply.content)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith(postId);
    expect(api.replies).toHaveBeenCalledWith(postId, 0);
  });

  it('does not load replies or show a composer for an inaccessible post', async () => {
    api.post.mockResolvedValue(null);
    mount(deepLink);
    expect(await screen.findByText('Inlägget finns inte längre eller är inte tillgängligt för ditt konto.')).toBeInTheDocument();
    expect(api.replies).not.toHaveBeenCalled();
    expect(api.helpful).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Ditt svar' })).not.toBeInTheDocument();
  });

  it('validates malformed shared links without making a target query', async () => {
    mount('/app/community?post=not-a-uuid');
    expect(await screen.findByText('Länken till inlägget är ogiltig.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('distinguishes loading, failed reads and an empty thread, and retries the failed read', async () => {
    let rejectRead: (error: Error) => void;
    api.replies.mockImplementationOnce(() => new Promise((_, reject) => { rejectRead = reject; }));
    api.replies.mockResolvedValue({ replies: [], total: 0, offset: 0 });
    mount(deepLink);
    expect(await screen.findByText('Hämtar svaren…')).toBeInTheDocument();
    rejectRead(new Error('Offline'));
    expect(await screen.findByText('Kunde inte hämta svaren')).toBeInTheDocument();
    expect(screen.queryByText('Inga svar ännu.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Inga svar ännu.')).toBeInTheDocument();
  });

  it('keeps a failed draft and reuses its request id when retried, then refreshes the feed count', async () => {
    api.publish.mockRejectedValueOnce(new Error('Svaret kunde inte publiceras. Din text finns kvar. Försök igen.'));
    mount(deepLink);
    const input = await screen.findByRole('textbox', { name: 'Ditt svar' });
    fireEvent.change(input, { target: { value: '  Mitt nya svar  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicera svar' }));
    expect(await screen.findByText('Svaret kunde inte publiceras. Din text finns kvar. Försök igen.')).toBeInTheDocument();
    expect(input).toHaveValue('  Mitt nya svar  ');
    fireEvent.click(screen.getByRole('button', { name: 'Publicera svar' }));
    await waitFor(() => expect(input).toHaveValue(''));
    expect(api.publish).toHaveBeenCalledTimes(2);
    expect(api.publish.mock.calls[0][0]).toEqual({ postId, userId: owner, content: 'Mitt nya svar', requestId });
    expect(api.publish.mock.calls[1][0]).toEqual(api.publish.mock.calls[0][0]);
    await waitFor(() => expect(api.posts).toHaveBeenCalledTimes(2));
  });

  it('blocks duplicate submits while publishing and disables an empty answer', async () => {
    let finish: (value: typeof reply) => void;
    api.publish.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    mount(deepLink);
    const input = await screen.findByRole('textbox', { name: 'Ditt svar' });
    expect(screen.getByRole('button', { name: 'Publicera svar' })).toBeDisabled();
    fireEvent.change(input, { target: { value: 'Ett svar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicera svar' }));
    const pending = await screen.findByRole('button', { name: 'Publicerar…' });
    fireEvent.click(pending);
    expect(api.publish).toHaveBeenCalledTimes(1);
    expect(input).toBeDisabled();
    finish(reply);
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('resets the draft and removes author actions after an account switch', async () => {
    const view = mount(deepLink);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Ditt svar' }), { target: { value: 'Privat oskickat utkast' } });
    expect(await screen.findByRole('button', { name: 'Markera som hjälpsamt' })).toBeInTheDocument();
    api.userId = otherUser;
    view.rerender(<view.App />);
    expect(await screen.findByRole('textbox', { name: 'Ditt svar' })).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Markera som hjälpsamt' })).not.toBeInTheDocument();
    expect(api.publish).not.toHaveBeenCalled();
  });

  it('lets the post author choose and remove a helpful answer with the right post binding', async () => {
    mount(deepLink);
    const mark = await screen.findByRole('button', { name: 'Markera som hjälpsamt' });
    api.helpful.mockResolvedValue({ available: true, answer: reply });
    fireEvent.click(mark);
    await waitFor(() => expect(api.mark).toHaveBeenCalledWith({ postId, commentId: replyId, userId: owner }));
    expect(await screen.findByText('Hjälpsamt svar – valt av inläggsförfattaren')).toBeInTheDocument();
    expect(screen.getAllByText(reply.content)).toHaveLength(1);
    api.helpful.mockResolvedValue({ available: true, answer: null });
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort markeringen' }));
    await waitFor(() => expect(api.mark).toHaveBeenLastCalledWith({ postId, commentId: null, userId: owner }));
  });

  it('keeps replies readable and writable before the helpful-answer migration is deployed', async () => {
    api.helpful.mockResolvedValue({ available: false, answer: null });
    mount(deepLink);
    expect(await screen.findByText(reply.content)).toBeInTheDocument();
    expect(await screen.findByText('Markering av hjälpsamma svar är tillfälligt otillgänglig.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Markera som hjälpsamt' })).not.toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Ditt svar' });
    fireEvent.change(input, { target: { value: 'Svar utan ny tabell' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicera svar' }));
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith({ postId, userId: owner, content: 'Svar utan ny tabell', requestId }));
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('preserves loaded replies if loading the next page fails and can retry the same page', async () => {
    api.replies.mockResolvedValueOnce({ replies: [reply], total: 2, offset: 0 })
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValue({ replies: [{ ...reply, id: 'older-reply', content: 'Ett äldre svar' }], total: 2, offset: 1 });
    mount(deepLink);
    fireEvent.click(await screen.findByRole('button', { name: 'Visa äldre svar' }));
    expect(await screen.findByText('Kunde inte hämta fler eller uppdaterade svar')).toBeInTheDocument();
    expect(screen.getByText(reply.content)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Ett äldre svar')).toBeInTheDocument();
    expect(api.replies).toHaveBeenLastCalledWith(postId, 1);
  });

  it('copies a navigable link and supplies a manual copy fallback when clipboard access fails', async () => {
    mount(deepLink);
    const dialog = await screen.findByRole('dialog');
    const share = await within(dialog).findByRole('button', { name: 'Kopiera länk till inlägget' });
    fireEvent.click(share);
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`https://honsgarden.se${deepLink}`));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith({ title: 'Länken till inlägget är kopierad' }));
    api.toast.mockClear();
    vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('Denied'));
    fireEvent.click(share);
    expect(await screen.findByRole('textbox', { name: 'Länk till inlägget' })).toHaveValue(`https://honsgarden.se${deepLink}`);
    expect(api.toast).not.toHaveBeenCalled();
  });
});
