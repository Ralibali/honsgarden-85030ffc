# Community threads and helpful answers

The comment button opens `/app/community?post=<uuid>`. The thread is read independently of the feed's 100-post limit and optional hatch-week filter. The existing login return path preserves this query parameter. Copying an in-app share link uses the public web address, including from preview/native clients, and provides a manual copy field if clipboard access is unavailable.

## Runtime behavior

- Replies use the existing `community_comments` table through the normal authenticated Supabase client. They load in pages of 30, newest first. Errors remain distinct from an empty thread.
- Feed totals page through all matching replies and reactions with the existing `selectAll` helper and stable ID ordering; the PostgREST 1,000-row cap does not silently truncate the counts.
- The composer verifies the active account, trims text, limits it to 2,000 characters, prevents concurrent submissions and retains the draft and request ID on a retry. A duplicate-key response is reconciled only against the same comment ID, post, author and content.
- Query caches and the composer are scoped to the current account and post. A parent post that is missing or hidden by RLS does not expose a reply form or initiate reply reads.
- Only a post's author can select one helpful answer. Other members can read that selection while they can read its parent post. The selected reply is shown above the paginated replies, including when it is on an older page.

## Database rollout

The new migration is `supabase/migrations/20261214200000_community_replies_and_helpful_answers.sql`. It was installed through the project's managed Lovable migration process on 2026-12-14 as `drizzle/migrations/0007_community_replies_and_helpful_answers.sql`. The recorded file matches the reviewed SQL. Read-only production checks confirmed RLS, the composite foreign key, the identity trigger, the restrictive INSERT policy and grants. No production test posts or replies were created. Do not replay the source migration.

The migration expects the existing `community_posts`, `community_comments`, `auth.users` and authenticated read policies. It does not replace or broaden the current SELECT policies. It adds:

1. A comment INSERT policy and a restrictive guard requiring the authenticated author and a parent post visible through the existing RLS rules. The restrictive guard applies even when an older permissive INSERT policy exists.
2. A trigger preventing authenticated comment updates from changing the post, author, ID or creation timestamp. Existing content-editing permissions remain in effect.
3. `community_helpful_answers`, with one row per post, owner-only writes and a composite foreign key `(post_id, comment_id)` to the **same** comment's `(post_id, id)`. A comment from another post cannot be chosen, even when the chooser owns both posts.

Deleting a post, its chosen reply or the selecting account removes the selection by foreign-key cascade. The selecting account's data export includes its selection rows.

The reply dialog is compatible with the existing schema before this migration: a missing helpful-answer table (`42P01`/`PGRST205`) disables only the helpful-answer feature. Other errors remain visible with a retry action. Reply creation continues to depend on the existing authenticated comment INSERT policy until the new migration is applied. No service-role key, public write policy, production migration or notification dispatch is used by this change.

Rollback is in `supabase/rollback/20261214200000_community_replies_and_helpful_answers.rollback.sql`. It removes selections, the new policies and metadata guard while retaining posts and replies. Removing selections is the data loss associated with rolling back this optional feature.

## Verification

The regression suites cover opening/closing threads, login return paths, group-preserving URLs, pagination errors, inaccessible posts, account changes, draft preservation, retry deduplication, clipboard failures and operation before the new schema is present.

`tests/server/communityThreadsDatabase.test.ts` uses an isolated PGlite database with the repository's existing community read-policy migration and post-author migration. It exercises authenticated and anonymous roles, forged authors, inaccessible parents, cross-thread selection attempts, immutable reply identity, selection changes, foreign-key cleanup and rollback. The legacy table definitions are a minimal fixture because this repository does not include their original creation migrations; this is not a production schema or live policy audit.
