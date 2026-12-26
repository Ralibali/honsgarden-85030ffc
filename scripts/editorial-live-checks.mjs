/** Pure checks shared by live verification and its regression tests. */
import { JSDOM } from 'jsdom';
import { normalize, releaseIdentity, sha256 } from './editorial-release.mjs';

export const textOf = (html) => normalize(JSDOM.fragment(String(html || '').replace(/(<\/(?:p|h[1-6]|li|tr|th|td|ul|ol|div|section|blockquote)>|<br\s*\/?>)/gi, '$1 ')).textContent);
export const titleMatches = (actual, expected) => [expected, expected + ' | Hönsgården'].includes(normalize(actual));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

// Keep manually selected legacy releases and update manifests usable. Their
// observations are not source-bound original-article coordinator receipts.
export function prepareRelease(input) {
  const release = input.schema_version === 1 ? input : {
    ...input, schema_version: 0, site: 'honsgarden', source_commit: null,
  };
  if (release.schema_version === 0) release.release_id = releaseIdentity(release);
  validateRelease(release);
  return release;
}

export function validateRelease(release) {
  if (![0, 1].includes(release.schema_version) || !release.site) throw new Error('Invalid release identity');
  if (release.schema_version === 1 && !/^[a-f0-9]{40}$/.test(release.source_commit || '')) throw new Error('Invalid source commit');
  const origin = new URL(release.origin);
  if (origin.protocol !== 'https:' || origin.origin !== release.origin) throw new Error('Invalid canonical release origin');
  if (!Array.isArray(release.articles) || !release.articles.length || release.status === 'skipped') throw new Error('An empty or skipped release cannot be verified');
  if (release.release_id !== releaseIdentity(release)) throw new Error('Release identity does not match the reviewed manifest');
  const seen = new Set();
  for (const article of release.articles) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug) || seen.has(article.slug)) throw new Error('Invalid or duplicate release slug');
    seen.add(article.slug);
    // A correction can be a single sentence without a link of its own.
    const correction = article.correction === true;
    if (!/^[a-f0-9]{64}$/.test(article.sha256) || !article.title || !Array.isArray(article.markers_html) || article.markers_html.length < (correction ? 1 : 3)) throw new Error(article.slug + ': missing reviewed content');
    if (release.schema_version === 1 && (!uuid.test(article.row_id || '') || !article.content_id || !article.meta_title || !article.database_description || !article.meta_description || !Number.isFinite(Date.parse(article.published_at)))) throw new Error(article.slug + ': missing original article identity or metadata');
    if (!Array.isArray(article.cta_paths) || (!correction && !article.cta_paths.length)) throw new Error(article.slug + ': missing internal links');
    for (const path of [...article.cta_paths, ...(article.cover_image ? [article.cover_image] : [])]) {
      const url = new URL(path, origin);
      if (url.origin !== origin.origin || !String(path).startsWith('/') || String(path).startsWith('//')) throw new Error(article.slug + ': invalid internal resource');
    }
  }
  for (const [path, target] of Object.entries(release.redirects || {})) {
    for (const value of [path, target]) if (!value.startsWith('/') || value.startsWith('//') || new URL(value, origin).origin !== origin.origin) throw new Error('Invalid internal redirect');
  }
}

export function verifyPublishedRow(article, row, httpStatus = 200) {
  const errors = [];
  const observedHash = row ? sha256(row.content || '') : null;
  if (httpStatus !== 200 || !row || row.is_published !== true) errors.push('Article is not a published database row');
  if (row) {
    if (!uuid.test(row.id || '')) errors.push('Database row has no valid UUID');
    if (article.row_id && row.id !== article.row_id) errors.push('Database UUID differs from the intended original article');
    if (row.slug !== article.slug) errors.push('Database slug differs');
    if (observedHash !== article.sha256) errors.push('Database content differs from the reviewed source');
    if (normalize(row.title) !== article.title) errors.push('Database title differs');
    if (article.meta_title && normalize(article.row_id ? row.meta_title : (row.meta_title || row.title)) !== article.meta_title) errors.push('Database SEO title differs');
    const description = article.database_description || article.meta_description;
    if (description && normalize(article.row_id ? row.meta_description : (row.meta_description || row.excerpt)) !== description) errors.push('Database description differs');
    if (article.published_at && Date.parse(row.published_at) !== Date.parse(article.published_at)) errors.push('Database publication date differs');
  }
  return {
    slug: article.slug, row_id: row?.id ?? null, expected_row_id: article.row_id ?? null,
    source_content_id: article.content_id ?? null, http_status: httpStatus,
    expected_sha256: article.sha256, observed_sha256: observedHash, sha256: observedHash,
    published_at: row?.published_at ?? null, updated_at: row?.updated_at ?? null,
    verified: errors.length === 0, errors,
  };
}

/** Use the most specific matching agent group and longest allow/disallow rule. */
export function robotsAllows(robots, path, agentName) {
  const groups = [];
  let group = null;
  for (const source of robots.split(/\r?\n/)) {
    const line = source.replace(/#.*/, '').trim();
    const match = /^([^:]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const directive = match[1].toLowerCase().trim();
    const value = match[2].trim();
    if (directive === 'user-agent') {
      if (!group || group.rules.length) { group = { agents: [], rules: [] }; groups.push(group); }
      group.agents.push(value.toLowerCase());
    } else if (group && ['allow', 'disallow'].includes(directive) && value) group.rules.push({ allow: directive === 'allow', value });
  }
  const matching = groups.filter((item) => item.agents.some((agent) => agent !== '*' && agentName.toLowerCase().includes(agent)));
  const applicable = matching.length ? matching : groups.filter((item) => item.agents.includes('*'));
  let winner;
  for (const rule of applicable.flatMap((item) => item.rules)) {
    const anchored = rule.value.endsWith('$');
    const pattern = (anchored ? rule.value.slice(0, -1) : rule.value).split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    if (new RegExp('^' + pattern + (anchored ? '$' : '')).test(path)) {
      const length = rule.value.replace(/[*$]/g, '').length;
      if (!winner || length > winner.length || (length === winner.length && rule.allow)) winner = { ...rule, length };
    }
  }
  return !winner || winner.allow;
}

export function inspectArticleHtml(article, { html, status = 200, robots = '', sitemapUrls = [], origin, xRobotsTag = '' }) {
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  const dom = new JSDOM(html, { url: origin });
  try {
    const doc = dom.window.document;
    const path = '/blogg/' + article.slug;
    const articleNode = doc.querySelector('article');
    const content = articleNode?.cloneNode(true);
    // Data in hydration scripts or hidden fallback containers is not article HTML.
    content?.querySelectorAll('script,style,noscript,template,[hidden],[aria-hidden="true"]').forEach((node) => node.remove());
    const visibleText = textOf(content?.innerHTML);
    const headings = [...doc.querySelectorAll('h1')].map((node) => normalize(node.textContent));
    const canonical = [...doc.querySelectorAll('link[rel="canonical"]')].map((node) => node.href);
    const robotsMeta = [...doc.querySelectorAll('meta[name="robots"],meta[name="googlebot"],meta[name="bingbot"]')].map((node) => node.content).join(',');
    const hero = articleNode?.querySelector('img');
    const heroSrc = hero?.getAttribute('src');
    check(status === 200, 'Article HTTP ' + status);
    check(headings.length === 1 && headings[0] === article.title, 'Incorrect H1');
    check(canonical.length === 1 && canonical[0] === origin + path, 'Incorrect canonical');
    if (article.meta_title) check(titleMatches(doc.title, article.meta_title), 'Incorrect SEO title');
    if (article.meta_description) check(normalize(doc.querySelector('meta[name="description"]')?.content) === article.meta_description, 'Incorrect description');
    check(!/\b(?:noindex|none)\b/i.test(robotsMeta + ',' + xRobotsTag), 'Article is noindex');
    check(robotsAllows(robots, path, 'Googlebot') && robotsAllows(robots, path, 'Bingbot'), 'Article is blocked by robots.txt');
    check(sitemapUrls.includes(origin + path), 'Article is missing from sitemap');
    check(Boolean(articleNode) && !articleNode.matches('[hidden],[aria-hidden="true"]'), 'Missing visible article element');
    for (const marker of article.markers_html) check(visibleText.includes(textOf(marker)), 'Reviewed block is missing from article HTML');
    const links = [...(articleNode?.querySelectorAll('a[href]') || [])].map((node) => node.href);
    for (const link of article.cta_paths) check(links.includes(new URL(link, origin).href), 'Missing internal link: ' + link);
    check(Boolean(heroSrc) && (!article.cover_image || new URL(heroSrc, origin).href === new URL(article.cover_image, origin).href), 'Incorrect hero image');
    check(Boolean(hero?.getAttribute('alt')?.trim()), 'Missing hero image alternative text');
    return { slug: article.slug, url: origin + path, http_status: status, h1: headings, canonical, hero_src: heroSrc, blocks_checked: article.markers_html.length, verified: errors.length === 0, errors };
  } finally { dom.window.close(); }
}

