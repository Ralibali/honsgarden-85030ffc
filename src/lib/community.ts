import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { selectAll } from '@/lib/selectAll';

export const COMMUNITY_REPLY_MAX_LENGTH = 2000;
export const COMMUNITY_REPLY_PAGE_SIZE = 30;
const POST_FIELDS = 'id,user_id,title,content,category,created_at,is_pinned' as const;
const REPLY_FIELDS = 'id,post_id,user_id,content,image_url,created_at' as const;

export type CommunityPost = Pick<Tables<'community_posts'>,
  'id' | 'user_id' | 'title' | 'content' | 'category' | 'created_at' | 'is_pinned'>;
export type CommunityReply = Tables<'community_comments'>;
export type CommunityFeedPost = CommunityPost & { likes: number; comments: number; liked: boolean };

export function isCommunityPostId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** Use the public web address even when copied from a native app or preview. */
export function communityPostLink(postId: string): string {
  if (!isCommunityPostId(postId)) throw new Error('Länken till inlägget är ogiltig.');
  return `https://honsgarden.se/app/community?post=${encodeURIComponent(postId)}`;
}

async function requireCommunityUser(expectedUserId: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== expectedUserId) {
    throw new Error('Din inloggning har ändrats. Ladda om sidan innan du fortsätter.');
  }
  return data.user.id;
}

export async function fetchCommunityPosts(group: string | null, userId: string): Promise<CommunityFeedPost[]> {
  await requireCommunityUser(userId);
  let query = supabase.from('community_posts').select(POST_FIELDS);
  if (group) query = query.eq('category', group);
  const { data: posts, error } = await query.order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  if (!posts?.length) return [];

  const ids = posts.map(post => post.id);
  const [reactions, comments] = await Promise.all([
    selectAll(() => supabase.from('community_reactions').select('post_id,user_id,reaction_type').in('post_id', ids).order('id')),
    selectAll(() => supabase.from('community_comments').select('post_id').in('post_id', ids).order('id')),
  ]);
  // A failed read is not a reliable count of zero replies or likes.
  if (reactions.error) throw reactions.error;
  if (comments.error) throw comments.error;

  return posts.map(post => {
    const likes = (reactions.data ?? []).filter(row => row.post_id === post.id && row.reaction_type === 'like');
    return {
      ...post,
      likes: likes.length,
      comments: (comments.data ?? []).filter(row => row.post_id === post.id).length,
      liked: likes.some(row => row.user_id === userId),
    };
  });
}

export async function fetchCommunityPost(postId: string): Promise<CommunityPost | null> {
  const { data, error } = await supabase.from('community_posts').select(POST_FIELDS).eq('id', postId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchCommunityReplies(postId: string, offset: number) {
  const { data, count, error } = await supabase.from('community_comments')
    .select(REPLY_FIELDS, { count: 'exact' }).eq('post_id', postId)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(offset, offset + COMMUNITY_REPLY_PAGE_SIZE - 1);
  if (error) throw error;
  const replies = data ?? [];
  return { replies, total: count ?? replies.length, offset };
}

export async function publishCommunityReply({ postId, userId, content, requestId }: {
  postId: string; userId: string; content: string; requestId: string;
}): Promise<CommunityReply> {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length > COMMUNITY_REPLY_MAX_LENGTH) {
    throw new Error(`Skriv ett svar på 1–${COMMUNITY_REPLY_MAX_LENGTH} tecken.`);
  }
  await requireCommunityUser(userId);
  const { data, error } = await supabase.from('community_comments')
    .insert({ id: requestId, post_id: postId, user_id: userId, content: trimmed })
    .select(REPLY_FIELDS).single();
  if (!error && data) return data;

  // A retry after a lost response must not create a second reply. The draft keeps
  // its request id until a confirmed success, and collisions are checked in scope.
  if (error?.code === '23505') {
    const existing = await supabase.from('community_comments').select(REPLY_FIELDS)
      .eq('id', requestId).eq('post_id', postId).eq('user_id', userId).maybeSingle();
    if (!existing.error && existing.data?.content === trimmed) return existing.data;
  }
  throw new Error('Svaret kunde inte publiceras. Din text finns kvar. Försök igen.');
}

export async function fetchHelpfulAnswer(postId: string): Promise<{ available: boolean; answer: CommunityReply | null }> {
  const selection = await supabase.from('community_helpful_answers').select('comment_id').eq('post_id', postId).maybeSingle();
  // Replies remain usable if the frontend arrives before the additive migration.
  if (selection.error?.code === '42P01' || selection.error?.code === 'PGRST205') {
    return { available: false, answer: null };
  }
  if (selection.error) throw selection.error;
  if (!selection.data) return { available: true, answer: null };

  const reply = await supabase.from('community_comments').select(REPLY_FIELDS)
    .eq('id', selection.data.comment_id).eq('post_id', postId).maybeSingle();
  if (reply.error) throw reply.error;
  return { available: true, answer: reply.data };
}

export async function selectHelpfulAnswer({ postId, commentId, userId }: {
  postId: string; commentId: string | null; userId: string;
}) {
  await requireCommunityUser(userId);
  const post = await fetchCommunityPost(postId);
  if (!post || post.user_id !== userId) throw new Error('Bara inläggsförfattaren kan markera ett hjälpsamt svar.');

  const result = commentId === null
    ? await supabase.from('community_helpful_answers').delete().eq('post_id', postId).eq('user_id', userId)
    : await supabase.from('community_helpful_answers').upsert({ post_id: postId, comment_id: commentId, user_id: userId }, { onConflict: 'post_id' });
  if (result.error) throw new Error('Markeringen kunde inte sparas. Försök igen.');
}
