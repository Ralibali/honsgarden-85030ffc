// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Loggan i mejlen är bred. Sätter man både bredd och höjd trycks den ihop.
it('mejlens logga har bara bredd angiven', () => {
  const squeezed = readdirSync('supabase/functions', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) => {
      const source = readFileSync(`supabase/functions/${file}`, 'utf8');
      const images = source.match(/<img\b[^>]*(?:LOGO_URL|logo-honsgarden)[^>]*>/gi) ?? [];
      return images.some((image) => /\sheight=/.test(image));
    });
  expect(squeezed).toEqual([]);
});
