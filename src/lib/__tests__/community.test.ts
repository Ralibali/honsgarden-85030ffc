import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COMMUNITY_REPLY_MAX_LENGTH, communityPostLink, fetchCommunityPosts, fetchCommunityReplies,
  fetchHelpfulAnswer, publishCommunityReply, selectHelpfulAnswer,
} from '@/lib/community';

const client = vi.hoisted(() => ({ from: vi.fn(), getUser: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: client.from, auth: { getUser: client.getUser } } }));

const userId = '00000000-0000-4000-8000-000000000001';
const postId = '10000000-0000-4000-8000-000000000001';
const requestId = '20000000-0000-4000-8000-000000000001';
const reply = { id: requestId, post_id: postId, user_id: userId, content: 'Mitt svar', created_at: '2026-12-14T12:00:00Z', image_url: null };
type Result = { data: unknown; error: { code?: string; message?: string } | null; count?: number };
type Call = { table: string; filters: [string, unknown][]; inserted?: unknown; orders: unknown[]; range?: number[] };
const results = new Map<string, Result[]>();
let calls: Call[];

function enqueue(table: string, ...values: Result[]) { results.set(table, values); }
beforeEach(() => {
  vi.clearAllMocks(); results.clear(); calls = [];
  client.getUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
  client.from.mockImplementation((table: string) => {
    const call: Call = { table, filters: [], orders: [] };
    calls.push(call);
    const result = results.get(table)?.shift() ?? { data: null, error: null };
    const query = {
      select: () => query, limit: () => query,
      eq: (column: string, value: unknown) => { call.filters.push([column, value]); return query; },
      in: (column: string, value: unknown) => { call.filters.push([column, value]); return query; },
      order: (column: string, value: unknown) => { call.orders.push([column, value]); return query; },
      range: (start: number, end: number) => { call.range = [start, end]; return query; },
      insert: (payload: unknown) => { call.inserted = payload; return query; },
      upsert: (payload: unknown) => { call.inserted = payload; return query; },
      delete: () => query, single: async () => result, maybeSingle: async () => result,
      then: (resolve: (value: Result) => void) => Promise.resolve(result).then(resolve),
    };
    return query;
  });
});

describe('community API', () => {
  it('creates a canonical deep link and rejects invalid post ids', () => {
    expect(communityPostLink(postId)).toBe(`https://honsgarden.se/app/community?post=${postId}`);
    expect(() => communityPostLink('x&returnTo=https://other.test')).toThrow();
  });

  it('writes trimmed text only as the currently verified account', async () => {
    enqueue('community_comments', { data: reply, error: null });
    expect(await publishCommunityReply({ postId, userId, requestId, content: '  Mitt svar\n ' })).toEqual(reply);
    expect(calls[0].inserted).toEqual({ id: requestId, post_id: postId, user_id: userId, content: 'Mitt svar' });
    client.getUser.mockResolvedValue({ data: { user: { id: 'another-account' } }, error: null });
    await expect(publishCommunityReply({ postId, userId, requestId, content: 'Svar' })).rejects.toThrow('inloggning');
    expect(client.from).toHaveBeenCalledTimes(1);
  });

  it('rejects empty and overlong text before any database write', async () => {
    for (const content of [' \n ', 'x'.repeat(COMMUNITY_REPLY_MAX_LENGTH + 1)]) {
      await expect(publishCommunityReply({ postId, userId, requestId, content })).rejects.toThrow('tecken');
    }
    expect(client.from).not.toHaveBeenCalled();
  });

  it('reconciles an idempotent retry only with the same account, post and content', async () => {
    enqueue('community_comments', { data: null, error: { code: '23505' } }, { data: reply, error: null });
    expect(await publishCommunityReply({ postId, userId, requestId, content: reply.content })).toEqual(reply);
    expect(calls[1].filters).toEqual([['id', requestId], ['post_id', postId], ['user_id', userId]]);
    enqueue('community_comments', { data: null, error: { code: '23505' } }, { data: { ...reply, content: 'Annan text' }, error: null });
    await expect(publishCommunityReply({ postId, userId, requestId, content: reply.content })).rejects.toThrow('kunde inte publiceras');
  });

  it('does not turn a failed reply count into zero replies in the feed', async () => {
    enqueue('community_posts', { data: [{ id: postId }], error: null });
    enqueue('community_reactions', { data: [], error: null });
    enqueue('community_comments', { data: null, error: { message: 'Unavailable' } });
    await expect(fetchCommunityPosts(null, userId)).rejects.toEqual({ message: 'Unavailable' });
  });

  it('counts replies and likes beyond the PostgREST 1,000-row cap across the feed', async () => {
    const secondPost = '10000000-0000-4000-8000-000000000002';
    enqueue('community_posts', { data: [{ id: postId }, { id: secondPost }], error: null });
    enqueue('community_reactions',
      { data: Array.from({ length: 1000 }, () => ({ post_id: postId, user_id: 'other', reaction_type: 'like' })), error: null },
      { data: [{ post_id: secondPost, user_id: userId, reaction_type: 'like' }, { post_id: postId, user_id: userId, reaction_type: 'other' }], error: null });
    enqueue('community_comments',
      { data: Array.from({ length: 1000 }, () => ({ post_id: postId })), error: null },
      { data: [{ post_id: secondPost }, { post_id: secondPost }], error: null });

    expect(await fetchCommunityPosts(null, userId)).toEqual([
      { id: postId, likes: 1000, comments: 1000, liked: false },
      { id: secondPost, likes: 1, comments: 2, liked: true },
    ]);
    for (const table of ['community_reactions', 'community_comments']) {
      const pages = calls.filter(call => call.table === table);
      expect(pages.map(page => page.range)).toEqual([[0, 999], [1000, 1999]]);
      expect(pages.every(page => page.orders.length === 1 && (page.orders[0] as unknown[])[0] === 'id')).toBe(true);
      expect(pages.every(page => page.filters[0][0] === 'post_id')).toBe(true);
    }
  });

  it('rejects partial feed totals when a later count page fails', async () => {
    enqueue('community_posts', { data: [{ id: postId }], error: null });
    enqueue('community_reactions', { data: [], error: null });
    enqueue('community_comments',
      { data: Array.from({ length: 1000 }, () => ({ post_id: postId })), error: null },
      { data: null, error: { message: 'Second page failed' } });
    await expect(fetchCommunityPosts(null, userId)).rejects.toEqual({ message: 'Second page failed' });
  });

  it('paginates only the chosen post in a stable newest-first order', async () => {
    enqueue('community_comments', { data: [reply], error: null, count: 31 });
    expect(await fetchCommunityReplies(postId, 30)).toEqual({ replies: [reply], total: 31, offset: 30 });
    expect(calls[0]).toMatchObject({ filters: [['post_id', postId]], range: [30, 59], orders: [['created_at', { ascending: false }], ['id', { ascending: false }]] });
  });

  it('tolerates only a missing helpful-answer table during staged deployment', async () => {
    enqueue('community_helpful_answers', { data: null, error: { code: 'PGRST205' } });
    expect(await fetchHelpfulAnswer(postId)).toEqual({ available: false, answer: null });
    enqueue('community_helpful_answers', { data: null, error: { code: '42501' } });
    await expect(fetchHelpfulAnswer(postId)).rejects.toEqual({ code: '42501' });
  });

  it('looks up a chosen answer in the same post and does not let a non-author select one', async () => {
    enqueue('community_helpful_answers', { data: { comment_id: requestId }, error: null });
    enqueue('community_comments', { data: reply, error: null });
    expect((await fetchHelpfulAnswer(postId)).answer).toEqual(reply);
    expect(calls[1].filters).toEqual([['id', requestId], ['post_id', postId]]);
    enqueue('community_posts', { data: { id: postId, user_id: 'another-author' }, error: null });
    await expect(selectHelpfulAnswer({ postId, commentId: requestId, userId })).rejects.toThrow('inläggsförfattaren');
    expect(calls.filter(call => call.inserted)).toHaveLength(0);
  });
});
