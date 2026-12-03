/**
 * Read-only verification of an editorial release on the real domain.
 * node scripts/verify-editorial-live.mjs [--release=path] [--base-url=url] [--database-only] [--wait=600] [--browser]
 *
 * --release      defaults to content/editorial/live-release.json. For content updates,
 *                `node scripts/editorial-update.mjs release <slug>` writes one.
 * sha256         articles that carry it are first compared with the published database
 *                row (public publishable key in VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY).
 *                The HTML is prerendered at build time, so a build that ran before the SQL
 *                still serves the old text; the H1, title and markers checks then fail.
 * --base-url     fetches pages from another host, e.g. a local build. Canonical URLs and
 *                the sitemap must still name the release origin.
 * Browser mode needs playwright installed; see editorial-live.yml.
 * PLAYWRIGHT_EXECUTABLE_PATH lets a local run use an installed Chrome.
 */
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { isRobotsDisallowed, parseStarDisallows } from '../src/lib/sitemapPolicy.mjs';

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const releasePath = option('release') || 'content/editorial/live-release.json';
const release = JSON.parse(await readFile(releasePath, 'utf8'));
const origin = release.origin;
const baseUrl = option('base-url') || origin;
const normalize = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const fragmentText = (html) => normalize(JSDOM.fragment(html).textContent);
const waitSeconds = Number(option('wait') || 0);
const deadline = Date.now() + Math.min(Math.max(waitSeconds, 0), 900) * 1000;
const report = { checked_at: '', origin, base_url: baseUrl, release: releasePath, database: [], pages: [], redirects: [], browser: [] };
const output = 'artifacts/editorial-live';
await mkdir(output, { recursive: true });

async function verifyDatabase() {
  const articles = release.articles.filter((article) => article.sha256);
  if (!articles.length) return [];
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !key) return ['VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required to compare sha256 with the database'];
  const errors = [];
  for (const article of articles) {
    const url = new URL('/rest/v1/blog_posts', supabaseUrl);
    url.searchParams.set('select', 'slug,title,content,updated_at');
    url.searchParams.set('slug', 'eq.' + article.slug);
    url.searchParams.set('is_published', 'eq.true');
    const response = await fetch(url, { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(20000) });
    const rows = response.ok ? await response.json() : [];
    const row = rows[0];
    const sha256 = row ? createHash('sha256').update(row.content || '', 'utf8').digest('hex') : null;
    report.database.push({ slug: article.slug, status: response.status, sha256, updated_at: row?.updated_at ?? null });
    if (!row) {
      errors.push(article.slug + ' is not a published database row (HTTP ' + response.status + ')');
      continue;
    }
    if (sha256 !== article.sha256) errors.push(article.slug + ' database text is not the reviewed text (sha256 ' + sha256.slice(0, 12) + ', expected ' + article.sha256.slice(0, 12) + ')');
    if (normalize(row.title) !== article.title) errors.push(article.slug + ' database title is ' + JSON.stringify(row.title));
  }
  return errors;
}

async function request(path, redirect = 'follow') {
  // Absolute URLs on the release origin (prerendered hero images) follow --base-url too.
  const target = new URL(path, origin);
  const url = target.origin === new URL(origin).origin ? new URL(target.pathname + target.search, baseUrl) : target;
  return fetch(url, {
    redirect,
    signal: AbortSignal.timeout(20000),
    headers: { 'user-agent': 'Honsgarden-Editorial-Verification/1.0', 'cache-control': 'no-cache' },
  });
}

async function inspect() {
  const errors = [];
  const check = (ok, message) => { if (!ok) errors.push(message); };
  const sitemapResponse = await request('/sitemap.xml');
  const sitemap = await sitemapResponse.text();
  check(sitemapResponse.status === 200, 'sitemap HTTP ' + sitemapResponse.status);
  const robotsResponse = await request('/robots.txt');
  const robots = await robotsResponse.text();
  check(robotsResponse.status === 200, 'robots.txt HTTP ' + robotsResponse.status);
  const disallows = parseStarDisallows(robots);
  const checkedLinks = new Set();
  report.pages = [];
  report.redirects = [];
  for (const article of release.articles) {
    const path = '/blogg/' + article.slug;
    const response = await request(path, 'manual');
    const html = await response.text();
    const dom = new JSDOM(html);
    const doc = dom.window.document;
    const text = normalize(doc.body.textContent);
    const h1s = [...doc.querySelectorAll('h1')].map((node) => normalize(node.textContent));
    const canonical = [...doc.querySelectorAll('link[rel="canonical"]')].map((node) => node.href);
    const metaRobots = [...doc.querySelectorAll('meta[name="robots"]')].map((node) => node.content).join(',');
    check(response.status === 200, path + ' HTTP ' + response.status);
    check(h1s.length === 1 && h1s[0] === article.title, path + ' incorrect H1: ' + JSON.stringify(h1s));
    check(canonical.length === 1 && canonical[0] === origin + path, path + ' incorrect canonical');
    if (article.meta_title) check(normalize(doc.title).startsWith(article.meta_title), path + ' incorrect <title>: ' + JSON.stringify(normalize(doc.title)));
    if (article.meta_description) {
      const description = normalize(doc.querySelector('meta[name="description"]')?.getAttribute('content'));
      check(description === article.meta_description, path + ' incorrect meta description: ' + JSON.stringify(description));
    }
    check(!/noindex|none/i.test(metaRobots + ',' + response.headers.get('x-robots-tag')), path + ' noindex');
    check(!isRobotsDisallowed(path, disallows), path + ' blocked by robots.txt');
    check(sitemap.includes('<loc>' + origin + path + '</loc>'), path + ' missing in sitemap');
    for (const marker of article.markers_html) {
      check(text.includes(fragmentText(marker)), path + ' missing reviewed text in raw HTML');
    }
    const hero = doc.querySelector('article img');
    let heroStatus = null;
    if (hero?.getAttribute('src')) {
      try {
        const image = await request(hero.getAttribute('src'));
        heroStatus = image.status;
        check(image.status === 200 && /^image\//.test(image.headers.get('content-type') || ''), path + ' broken hero image');
        await image.arrayBuffer();
      } catch (error) {
        check(false, path + ' hero image could not be fetched: ' + error.message);
      }
    } else check(false, path + ' missing hero image');
    for (const link of article.cta_paths) {
      check([...doc.querySelectorAll('a[href]')].some((a) => new URL(a.getAttribute('href'), origin).pathname === new URL(link, origin).pathname), path + ' missing link ' + link);
      if (checkedLinks.has(link)) continue;
      checkedLinks.add(link);
      const target = await request(link);
      const targetHtml = await target.text();
      const targetDom = new JSDOM(targetHtml);
      const headings = normalize([...targetDom.window.document.querySelectorAll('h1')].map((node) => node.textContent).join(' '));
      check(target.status === 200 && headings.length > 0 && !/404|hittades inte|sidan finns inte/i.test(headings), link + ' broken link or soft 404');
      targetDom.window.close();
    }
    report.pages.push({ path, status: response.status, h1: h1s, canonical, hero_status: heroStatus });
    dom.window.close();
  }
  for (const [path, target] of Object.entries(release.redirects)) {
    const response = await request(path, 'manual');
    const location = response.headers.get('location');
    check([301, 308].includes(response.status) && location && new URL(location, origin).pathname === target, path + ' missing permanent redirect to ' + target);
    check(!sitemap.includes('<loc>' + origin + path + '</loc>'), path + ' still in sitemap');
    report.redirects.push({ path, status: response.status, location });
  }
  return errors;
}

// The database is checked once, before any waiting: a deployment cannot fix a row
// that does not hold the reviewed text.
let errors = [];
try { errors = await verifyDatabase(); } catch (error) { errors = ['database: ' + error.message]; }

if (!errors.length && !process.argv.includes('--database-only')) {
  for (;;) {
    try { errors = await inspect(); } catch (error) { errors = [error.message]; }
    if (!errors.length || Date.now() >= deadline) break;
    console.log('Waiting for deployment: ' + JSON.stringify(errors));
    await new Promise((resolve) => setTimeout(resolve, Math.min(30000, Math.max(0, deadline - Date.now()))));
  }
}

if (!errors.length && !process.argv.includes('--database-only') && process.argv.includes('--browser')) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport });
      for (const article of release.articles) {
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        try {
          await page.goto(new URL('/blogg/' + article.slug, baseUrl).href, { waitUntil: 'networkidle', timeout: 45000 });
          await page.locator('h1').first().waitFor();
          const headings = await page.locator('h1').allTextContents();
          const bodyText = normalize(await page.locator('body').innerText());
          const checks = {
            slug: article.slug, width: viewport.width,
            h1: headings.length === 1 && normalize(headings[0]) === article.title,
            title: !article.meta_title || normalize(await page.title()).startsWith(article.meta_title),
            reviewed_text: article.markers_html.every((marker) => bodyText.includes(fragmentText(marker))),
            hero_loaded: await page.locator('article img').first().evaluate((img) => img.complete && img.naturalWidth > 0),
            no_horizontal_overflow: await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
            page_errors: pageErrors,
          };
          await page.screenshot({ path: output + '/' + article.slug + '-' + viewport.width + '.png', fullPage: true });
          report.browser.push(checks);
          if (!checks.h1 || !checks.title || !checks.reviewed_text || !checks.hero_loaded || !checks.no_horizontal_overflow || pageErrors.length) errors.push('Browser failed: ' + JSON.stringify(checks));
        } catch (error) { errors.push(article.slug + ' browser ' + viewport.width + ': ' + error.message); }
        await page.close();
      }
      await context.close();
    }
  } finally { await browser.close(); }
}
report.checked_at = new Date().toISOString();
report.errors = errors;
await writeFile(output + '/report.json', JSON.stringify(report, null, 2) + '\n');
console.log('EDITORIAL_LIVE:' + JSON.stringify(report));
if (errors.length) process.exitCode = 1;
