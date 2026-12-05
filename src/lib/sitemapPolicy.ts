/**
 * Sitemap-policy: sitemap === publika, robots-tillåtna sidor.
 *
 * VIKTIGT: Håll denna fil i sync med `src/lib/sitemapPolicy.mjs` (samma logik).
 *  - .ts  används av tester
 *  - .mjs används av scripts/prerender-blog-posts.mjs och scripts/generate-sitemap.mjs
 *
 * Google prefix-matchar Disallow: /app mot /app-for-honsagare. Använd /app/.
 * Intern matchning strippar avslutande slash, så /app/ blockerar /app och /app/dashboard.
 */

export function pathnameFromLoc(loc = ''): string {
  const value = String(loc).trim();
  if (!value) return '';
  try {
    if (/^https?:\/\//i.test(value)) return new URL(value).pathname || '/';
  } catch {
    /* fall through */
  }
  return value.startsWith('/') ? value : `/${value}`;
}

export function parseStarDisallows(robotsTxt = ''): string[] {
  const disallows: string[] = [];
  let inStarGroup = false;
  let seenUserAgent = false;

  for (const rawLine of String(robotsTxt).split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === 'user-agent') {
      seenUserAgent = true;
      inStarGroup = value === '*';
      continue;
    }
    if (!seenUserAgent) continue;
    if (inStarGroup && field === 'disallow' && value) {
      disallows.push(value);
    }
  }

  return disallows;
}

export function pathMatchesDisallow(pathname: string, disallow: string): boolean {
  const path = pathnameFromLoc(pathname);
  const rule = String(disallow || '').trim();
  if (!path || !rule) return false;

  const normalizedPath = path === '/' ? '/' : path.replace(/\/+$/, '');
  const normalizedRule = rule === '/' ? '/' : rule.replace(/\/+$/, '');
  if (normalizedRule === '/') return true;

  return normalizedPath === normalizedRule || normalizedPath.startsWith(`${normalizedRule}/`);
}

export function isRobotsDisallowed(loc: string, disallows: string[] = []): boolean {
  const path = pathnameFromLoc(loc);
  return disallows.some((rule) => pathMatchesDisallow(path, rule));
}

export function extractBlogArticlePosts(xml = ''): { slug: string }[] {
  const posts: { slug: string }[] = [];
  const seen = new Set<string>();
  const locRe = /<loc>\s*https?:\/\/[^<\s]+\/blogg\/([^</\s]+)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = locRe.exec(String(xml)))) {
    let slug = match[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      /* keep raw slug */
    }
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    posts.push({ slug });
  }
  return posts;
}

export function mergeBlogPosts<T extends { slug?: string }>(...lists: Array<T[] | null | undefined>): T[] {
  const bySlug = new Map<string, T>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const post of list) {
      if (!post?.slug) continue;
      bySlug.set(post.slug, { ...bySlug.get(post.slug), ...post });
    }
  }
  return [...bySlug.values()];
}

export function filterSitemapXml(xml = '', disallows: string[] = []): string {
  return String(xml).replace(/[ \t]*<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>\s*/g, (block, loc) => (
    isRobotsDisallowed(loc, disallows) ? '' : block
  ));
}

/* ------------------------------------------------------------------ */
/* Indexhygiene (V2 Swarm C) — speglar src/lib/sitemapPolicy.mjs        */
/* ------------------------------------------------------------------ */

/** Räknar publicerade artiklar per tagg. Kategorier räknas inte som taggar. */
export function countPostsPerTag(posts: { tags?: unknown }[] = []): Map<string, number> {
  const counts = new Map<string, number>();
  for (const post of posts) {
    if (!Array.isArray(post?.tags)) continue;
    for (const tag of post.tags as unknown[]) {
      if (typeof tag !== 'string' || !tag) continue;
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return counts;
}

/**
 * Normaliserar fritext-ort ("Örnsköldsvik", "Göteborg kommun") till samma
 * form som ort-slugarna i src/data/saljaAggOrter.ts ("ornskoldsvik").
 */
export function normalizeOrtKey(text = ''): string {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Sant om minst en aktiv annonsplats matchar ort-slugen på ordgräns.
 * Matchar t.ex. slug "goteborg" mot platsen "Göteborg" men inte "lund"
 * mot "Lundby".
 */
export function ortHasSupply(ortSlug: string, activeLocations: string[] = []): boolean {
  const key = normalizeOrtKey(ortSlug);
  if (!key) return false;
  const boundary = new RegExp(`(^|-)${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(-|$)`);
  return activeLocations.some((location) => boundary.test(normalizeOrtKey(location)));
}

/** Publika säljsidor, aldrig exempel, förhandsvisningar eller utgångna annonser. */
export function isPublicEggSaleListing(
  listing: { slug?: unknown; is_active?: unknown; expires_at?: unknown } | null | undefined,
  now = Date.now(),
): boolean {
  if (listing?.is_active !== true || typeof listing.slug !== 'string') return false;
  if (!/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(listing.slug)) return false;
  if (['agg', 'bergs-agg'].includes(listing.slug.toLowerCase())) return false;
  if (listing.expires_at != null) {
    const expires = typeof listing.expires_at === 'string' ? Date.parse(listing.expires_at) : NaN;
    if (!Number.isFinite(expires) || expires <= now) return false;
  }
  return true;
}
