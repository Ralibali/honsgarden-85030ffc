import { useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import QueryNotice from '@/components/QueryNotice';
import CommunityPostShare from './CommunityPostShare';
import { toast } from '@/hooks/use-toast';
import {
  COMMUNITY_REPLY_MAX_LENGTH, fetchCommunityPost, fetchCommunityReplies,
  fetchHelpfulAnswer, isCommunityPostId, publishCommunityReply, selectHelpfulAnswer,
  type CommunityReply,
} from '@/lib/community';

export default function CommunityThread({ postId, userId, onClose, returnFocusTo }: {
  postId: string; userId: string; onClose: () => void; returnFocusTo?: HTMLElement | null;
}) {
  const queryClient = useQueryClient();
  const validId = isCommunityPostId(postId);
  const [draft, setDraft] = useState('');
  const attempt = useRef<{ id: string; content: string } | null>(null);
  const postKey = ['community-thread', userId, postId];
  const repliesKey = ['community-replies', userId, postId];
  const helpfulKey = ['community-helpful-answer', userId, postId];

  // Fetch the target independently of the feed's latest 100 posts and group filter.
  const post = useQuery({ queryKey: postKey, queryFn: () => fetchCommunityPost(postId), enabled: validId });
  const replies = useInfiniteQuery({
    queryKey: repliesKey,
    queryFn: ({ pageParam }) => fetchCommunityReplies(postId, pageParam),
    initialPageParam: 0,
    getNextPageParam: last => last.offset + last.replies.length < last.total && last.replies.length > 0
      ? last.offset + last.replies.length : undefined,
    enabled: !!post.data,
  });
  const helpful = useQuery({
    queryKey: helpfulKey, queryFn: () => fetchHelpfulAnswer(postId), enabled: !!post.data,
  });

  const publish = useMutation({
    mutationFn: ({ content, requestId }: { content: string; requestId: string }) =>
      publishCommunityReply({ postId, userId, content, requestId }),
    onSuccess: async () => {
      setDraft('');
      attempt.current = null;
      toast({ title: 'Ditt svar är publicerat' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: repliesKey }),
        queryClient.invalidateQueries({ queryKey: ['community-posts'] }),
      ]);
    },
  });
  const markHelpful = useMutation({
    mutationFn: (commentId: string | null) => selectHelpfulAnswer({ postId, commentId, userId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: helpfulKey }),
  });

  function submitReply(event: React.FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || content.length > COMMUNITY_REPLY_MAX_LENGTH || publish.isPending) return;
    if (!attempt.current || attempt.current.content !== content) {
      attempt.current = { id: crypto.randomUUID(), content };
    }
    publish.mutate({ content, requestId: attempt.current.id });
  }

  const isPostAuthor = post.data?.user_id === userId;
  const selectedAnswer = helpful.data?.answer;
  // Offset pagination can overlap when another member replies between pages.
  const allReplies = [...new Map((replies.data?.pages.flatMap(page => page.replies) ?? [])
    .map(reply => [reply.id, reply])).values()];
  const canMarkHelpful = isPostAuthor && helpful.data?.available && !helpful.isError && !helpful.isFetching;

  function replyCard(reply: CommunityReply, selected = false) {
    return (
      <article key={reply.id} className={`rounded-xl border p-4 space-y-3 ${selected ? 'border-primary/30 bg-primary/5' : 'border-border'}`}>
        <div className="flex flex-wrap gap-2 items-center text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{reply.user_id === userId ? 'Du' : 'Hönsägare'}</span>
          {reply.user_id === post.data?.user_id && <Badge variant="secondary">Inläggsförfattare</Badge>}
          <time dateTime={reply.created_at}>{new Date(reply.created_at).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' })}</time>
        </div>
        {selected && <p className="text-sm font-medium text-primary flex items-center gap-2"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Hjälpsamt svar – valt av inläggsförfattaren</p>}
        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{reply.content || 'Svar med bild'}</p>
        {reply.image_url && /^https:\/\//i.test(reply.image_url) && <img src={reply.image_url} alt="Bild i svaret" loading="lazy" referrerPolicy="no-referrer" className="max-h-64 max-w-full rounded-lg object-contain" />}
        {canMarkHelpful && (
          <Button size="sm" variant="outline" disabled={markHelpful.isPending}
            onClick={() => markHelpful.mutate(selected ? null : reply.id)}>
            {selected ? 'Ta bort markeringen' : 'Markera som hjälpsamt'}
          </Button>
        )}
      </article>
    );
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-2xl p-4 sm:p-6" aria-describedby={undefined}
        onCloseAutoFocus={event => { if (returnFocusTo?.isConnected) { event.preventDefault(); returnFocusTo.focus(); } }}>
        <DialogHeader>
          <DialogTitle className="pr-10 break-words leading-snug">{post.data?.title || 'Svar på inlägg'}</DialogTitle>
        </DialogHeader>
        {!validId ? (
          <p role="status">Länken till inlägget är ogiltig.</p>
        ) : post.isPending ? (
          <QueryNotice title="Hämtar inlägget…" loading />
        ) : post.isError ? (
          <QueryNotice title="Kunde inte hämta inlägget" onRetry={() => void post.refetch()} />
        ) : !post.data ? (
          <p role="status">Inlägget finns inte längre eller är inte tillgängligt för ditt konto.</p>
        ) : (
          <>
            <section className="space-y-3 pb-3 border-b border-border">
              <Badge variant="secondary">{post.data.category || 'Fråga'}</Badge>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{post.data.content}</p>
              <div className="flex flex-wrap items-center"><CommunityPostShare postId={postId} /></div>
            </section>

            {selectedAnswer && replyCard(selectedAnswer, true)}
            {helpful.isError && <QueryNotice title="Kunde inte läsa markeringen för hjälpsamt svar" onRetry={() => void helpful.refetch()} />}
            {isPostAuthor && helpful.data?.available === false && <p role="status" className="text-sm text-muted-foreground">Markering av hjälpsamma svar är tillfälligt otillgänglig.</p>}
            {markHelpful.isError && <p role="alert" className="text-sm text-destructive">{markHelpful.error.message}</p>}

            <section aria-label="Svar" className="space-y-3">
              <h3 className="font-medium">Svar{replies.data ? ` (${replies.data.pages[0].total})` : ''}</h3>
              {replies.isPending ? <QueryNotice title="Hämtar svaren…" loading /> :
                replies.isError && !replies.data ? <QueryNotice title="Kunde inte hämta svaren" onRetry={() => void replies.refetch()} /> : (
                  <>
                    {allReplies.length === 0 && !selectedAnswer && <p className="text-sm text-muted-foreground">Inga svar ännu.</p>}
                    {allReplies.filter(reply => reply.id !== selectedAnswer?.id).map(reply => replyCard(reply))}
                    {replies.isError && <QueryNotice title="Kunde inte hämta fler eller uppdaterade svar" onRetry={() => void (replies.isFetchNextPageError ? replies.fetchNextPage() : replies.refetch())} />}
                    {replies.hasNextPage && <Button variant="outline" disabled={replies.isFetchingNextPage}
                      onClick={() => void replies.fetchNextPage()}>{replies.isFetchingNextPage ? 'Hämtar…' : 'Visa äldre svar'}</Button>}
                  </>
                )}
            </section>

            <form onSubmit={submitReply} className="space-y-3 border-t border-border pt-4">
              <label htmlFor="community-reply" className="text-sm font-medium">Ditt svar</label>
              <Textarea id="community-reply" value={draft} maxLength={COMMUNITY_REPLY_MAX_LENGTH}
                disabled={publish.isPending} className="min-h-[100px]"
                onChange={event => { setDraft(event.target.value); if (publish.isError) publish.reset(); }} />
              {publish.isError && <p role="alert" className="text-sm text-destructive">{publish.error.message}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{draft.length}/{COMMUNITY_REPLY_MAX_LENGTH}</span>
                <Button type="submit" disabled={!draft.trim() || publish.isPending} className="gap-2">
                  {publish.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                  {publish.isPending ? 'Publicerar…' : 'Publicera svar'}
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
