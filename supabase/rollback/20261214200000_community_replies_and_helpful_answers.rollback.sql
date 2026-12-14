-- Removes helpful-answer selections; posts and replies are retained.
begin;
drop table if exists public.community_helpful_answers;
drop index if exists public.community_comments_post_id_id_unique;
drop trigger if exists protect_community_comment_identity on public.community_comments;
drop function if exists public.community_comment_preserve_identity();
drop policy if exists "Members reply to visible posts" on public.community_comments;
drop policy if exists "Reply inserts require their author and visible post" on public.community_comments;
commit;
