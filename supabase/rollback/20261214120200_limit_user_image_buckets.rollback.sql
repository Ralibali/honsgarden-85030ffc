-- Rollback for 20261214120200_limit_user_image_buckets.sql.
-- Removes the size and type limits again. No migration ever set them, so NULL
-- is the previous state unless someone set limits in the dashboard: check
-- the values saved before deploy (see the deployment notes in the PR).
UPDATE storage.buckets
SET file_size_limit = NULL,
    allowed_mime_types = NULL
WHERE id IN ('egg-sale-images', 'hen-photos');
