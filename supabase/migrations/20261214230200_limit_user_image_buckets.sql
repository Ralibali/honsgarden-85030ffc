-- Users upload straight to these buckets, and the 5 MB limit and image-only
-- check ran only in the browser. egg-sale-images is public, so a request that
-- skipped the app could host an HTML or scripted SVG file under the project's
-- storage URL. Storage now enforces size and type itself.
--
-- The current settings are saved first, so the rollback restores exactly what
-- was there, including limits set in the dashboard. The backup schema is not
-- exposed through the API and grants nothing to anon or authenticated.
-- Rollback: supabase/rollback/20261214230200_limit_user_image_buckets.rollback.sql

CREATE SCHEMA IF NOT EXISTS migration_backup;
REVOKE ALL ON SCHEMA migration_backup FROM PUBLIC;

CREATE TABLE IF NOT EXISTS migration_backup.storage_bucket_settings (
  migration text NOT NULL,
  bucket_id text NOT NULL,
  file_size_limit bigint,
  allowed_mime_types text[],
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (migration, bucket_id)
);
ALTER TABLE migration_backup.storage_bucket_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON migration_backup.storage_bucket_settings FROM PUBLIC;

-- A second run keeps the first copy, so the backup always holds the settings
-- from before this migration.
INSERT INTO migration_backup.storage_bucket_settings (migration, bucket_id, file_size_limit, allowed_mime_types)
SELECT '20261214230200', id, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('egg-sale-images', 'hen-photos')
ON CONFLICT (migration, bucket_id) DO NOTHING;

UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/avif',
      'image/gif', 'image/heic', 'image/heif'
    ]
WHERE id IN ('egg-sale-images', 'hen-photos');
