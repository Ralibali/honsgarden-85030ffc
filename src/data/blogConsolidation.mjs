import { CONSOLIDATED_BLOG_POSTS, consolidatedBlogTarget } from '../../supabase/functions/_shared/blogRoutes.mjs';
export { CONSOLIDATED_BLOG_POSTS, consolidatedBlogTarget, RETIRED_TAG, RETIRED_BLOG_SLUGS, withoutConsolidatedPosts } from '../../supabase/functions/_shared/blogRoutes.mjs';

/** Permanenta redirects för routeInventory/vercel.json. */
export const CONSOLIDATED_BLOG_REDIRECTS = Object.entries(CONSOLIDATED_BLOG_POSTS)
  .map(([slug, destination]) => ({ source: `/blogg/${slug}`, destination, statusCode: 301 }));

const INTERNAL_BLOG_HREF_RE = /(\shref=)(["'])(?:https:\/\/(?:www\.)?honsgarden\.se)?\/blogg\/([^"'#?\/]+)([#?][^"']*)?\2/gi;

/**
 * Pekar interna länkar i artikeltext direkt på målsidan, så att läsare och
 * crawlers slipper en redirect. Fragment/query följer inte med till målet.
 */
export function rewriteConsolidatedBlogLinks(html = '') {
  const canonical = String(html).replace(/(\shref=)(["'])(?:(?:https?:\/\/)?(?:www\.)?honsgarden\.se|\/honsgarden\.se)?(\/(?:honsraser(?:-lista)?|dvarghons|skansk-blommehona|honsraser\/[a-z0-9-]+))\/?([?#][^"']*)?\2/gi,
    (_, attr, quote, path, suffix = '') => {
      const target = { '/honsraser': '/honsraser-lista', '/dvarghons': '/honsraser/dvarghons', '/skansk-blommehona': '/honsraser/skansk-blommehona' }[path] || path;
      return attr + quote + target + suffix + quote;
    });
  return canonical.replace(INTERNAL_BLOG_HREF_RE, (full, attr, quote, slug) => {
    let decoded = slug;
    try {
      decoded = decodeURIComponent(slug);
    } catch {
      /* behåll rå slug */
    }
    const target = consolidatedBlogTarget(decoded);
    return target ? `${attr}${quote}${target}${quote}` : full;
  });
}
