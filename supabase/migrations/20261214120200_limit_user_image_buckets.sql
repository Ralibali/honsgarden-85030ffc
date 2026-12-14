-- Users upload straight to these buckets, and the 5 MB limit and image-only
-- check ran only in the browser. egg-sale-images is public, so a request that
-- skipped the app could host an HTML or scripted SVG file under the project's
-- storage URL. Storage now enforces size and type itself.
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/avif',
      'image/gif', 'image/heic', 'image/heif'
    ]
WHERE id IN ('egg-sale-images', 'hen-photos');
