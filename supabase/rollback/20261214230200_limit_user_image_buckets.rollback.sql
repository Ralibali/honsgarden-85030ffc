-- Rollback for 20261214230200_limit_user_image_buckets.sql.
-- Puts back the size and type settings each bucket had before the migration,
-- as saved in migration_backup.storage_bucket_settings, then removes that copy.
-- The backup table and schema are dropped when nothing else is stored there.
-- Files uploaded in the meantime are not touched.
UPDATE storage.buckets AS b
SET file_size_limit = s.file_size_limit,
    allowed_mime_types = s.allowed_mime_types
FROM migration_backup.storage_bucket_settings AS s
WHERE s.migration = '20261214230200'
  AND s.bucket_id = b.id;

DELETE FROM migration_backup.storage_bucket_settings
WHERE migration = '20261214230200';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM migration_backup.storage_bucket_settings) THEN
    DROP TABLE migration_backup.storage_bucket_settings;
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'migration_backup'
    ) THEN
      DROP SCHEMA migration_backup;
    END IF;
  END IF;
END $$;
