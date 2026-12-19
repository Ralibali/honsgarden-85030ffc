// The edge function includes live egg shops and articles. Apply the same URL
// policy to its response and the checked-in fallback during rolling deployments.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { matchRoute, STATIC_PUBLIC_ROUTES } from '../src/lib/routeInventory.mjs';
import { isRobotsDisallowed, parseStarDisallows } from '../src/lib/sitemapPolicy.mjs';

const path = 'public/sitemap.xml';
const origin = 'https://honsgarden.se';
const disallows = parseStarDisallows(readFileSync('public/robots.txt', 'utf8'));
let xml;
try {
  const res = await fetch('https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/sitemap', {
    headers: { Accept: 'application/xml' }, signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  xml = await res.text();
  if (!xml.includes('<urlset') || !xml.includes('/blogg/bast-honsras-sverige')) throw new Error('incomplete sitemap');
} catch (error) {
  if (!existsSync(path)) throw error;
  console.warn('[sitemap] Using checked-in fallback:', error.message);
  xml = readFileSync(path, 'utf8');
}
const paths = new Set();
xml = xml.replace(/^[ \t]*<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>[ \t]*\n?/gm, (block, loc) => {
  const pathname = new URL(loc.trim()).pathname;
  const route = matchRoute(pathname);
  if (paths.has(pathname) || route.kind === 'redirect' || isRobotsDisallowed(pathname, disallows)
    || pathname.startsWith('/blogg/tagg/') || (pathname.startsWith('/blogg/') && route.kind === 'notfound')) return '';
  paths.add(pathname);
  return block;
});
for (const pathname of ['/honsraser/brahma', '/blogg/vad-kostar-en-hona',
  ...STATIC_PUBLIC_ROUTES.filter(path => path === '/verktyg' || path.startsWith('/verktyg/'))]) {
  if (!paths.has(pathname)) {
    xml = xml.replace('</urlset>', '  <url>\n    <loc>' + origin + pathname + '</loc>\n  </url>\n</urlset>');
    paths.add(pathname);
  }
}
writeFileSync(path, xml);
console.log('[sitemap]', paths.size, 'canonical URLs');
