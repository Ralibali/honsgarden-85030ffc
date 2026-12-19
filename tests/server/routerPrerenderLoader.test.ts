// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { loadPublicContent } from '../../scripts/prerender-blog-posts.mjs';

describe('production Vite prerender loader', () => {
  it('resolves React Router SSR exports and renders public pages without a browser', async () => {
    const content = await loadPublicContent();
    expect(content.publicPages['/priser']).toContain('<main');
    expect(content.publicPages['/verktyg/aggkalkylator']).toContain('Äggkalkylator');
    expect(content.landingNavigation.navbar).toContain('href=');
  }, 30_000);
});
