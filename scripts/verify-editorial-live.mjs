#!/usr/bin/env node
/** Read-only database, public HTML and desktop/mobile verification.
 * Defaults to the existing manual live-release.json; --release also accepts
 * editorial-release.mjs originals and editorial-update.mjs manual updates.
 * Optional --base-url previews never produce live coordinator receipts.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { normalize } from './editorial-release.mjs';
import { prepareRelease, verifyPublishedRow, inspectArticleHtml, textOf, titleMatches } from './editorial-live-checks.mjs';

const stage = () => ({ status: 'not_run', results: [], errors: [] });
const errorText = (error) => error instanceof Error ? error.message : String(error);

async function databaseStage(release, databaseConfig, fetchImpl) {
  const result = stage();
  if (!databaseConfig.url || !databaseConfig.key) return { ...result, status: 'failed', errors: ['Public database connection is missing'] };
  for (const article of release.articles) {
    try {
      const url = new URL('/rest/v1/blog_posts', databaseConfig.url);
      url.searchParams.set('select', 'id,slug,title,content,is_published,meta_title,meta_description,excerpt,published_at,updated_at');
      url.searchParams.set('slug', 'eq.' + article.slug);
      url.searchParams.set('is_published', 'eq.true');
      const response = await fetchImpl(url, { redirect: 'error', headers: { apikey: databaseConfig.key, Authorization: 'Bearer ' + databaseConfig.key }, signal: AbortSignal.timeout(20000) });
      const rows = response.ok ? await response.json() : [];
      const entry = verifyPublishedRow(article, Array.isArray(rows) && rows.length === 1 ? rows[0] : null, response.status);
      result.results.push(entry);
      result.errors.push(...entry.errors.map((error) => article.slug + ': ' + error));
    } catch (error) { result.errors.push(article.slug + ': ' + errorText(error)); }
  }
  result.status = result.errors.length ? 'failed' : 'passed';
  return result;
}

async function htmlStage(release, baseUrl, fetchImpl) {
  const result = stage();
  const request = (path, redirect = 'follow') => {
    const target = new URL(path, release.origin);
    const url = target.origin === release.origin ? new URL(target.pathname + target.search, baseUrl) : target;
    return fetchImpl(url, { redirect, signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Honsgarden-Editorial-Verification/1.0', 'cache-control': 'no-cache' } });
  };
  try {
    const robotsResponse = await request('/robots.txt');
    const robots = await robotsResponse.text();
    if (robotsResponse.status !== 200) result.errors.push('robots.txt HTTP ' + robotsResponse.status);
    const sitemapResponse = await request('/sitemap.xml');
    if (sitemapResponse.status !== 200) result.errors.push('sitemap HTTP ' + sitemapResponse.status);
    const xml = new JSDOM(await sitemapResponse.text(), { contentType: 'text/xml' });
    const sitemapUrls = [...xml.window.document.querySelectorAll('url > loc')].map((node) => node.textContent.trim());
    xml.window.close();
    const checkedLinks = new Set();
    for (const article of release.articles) {
      const response = await request('/blogg/' + article.slug, 'manual');
      const entry = inspectArticleHtml(article, { html: await response.text(), status: response.status, xRobotsTag: response.headers.get('x-robots-tag') || '', robots, sitemapUrls, origin: release.origin });
      const image = await request(article.cover_image || entry.hero_src || '/missing-editorial-image');
      entry.hero_status = image.status;
      if (image.status !== 200 || !/^image\//.test(image.headers.get('content-type') || '')) entry.errors.push('Hero image could not be loaded');
      await image.arrayBuffer();
      for (const link of article.cta_paths) {
        if (checkedLinks.has(link)) continue;
        checkedLinks.add(link);
        const target = await request(link);
        const dom = new JSDOM(await target.text());
        const headings = normalize([...dom.window.document.querySelectorAll('h1')].map((node) => node.textContent).join(' '));
        dom.window.close();
        if (target.status !== 200 || !headings || /404|hittades inte|sidan finns inte/i.test(headings)) entry.errors.push('Broken internal link or soft 404: ' + link);
      }
      entry.verified = entry.errors.length === 0;
      result.results.push(entry);
      result.errors.push(...entry.errors.map((error) => article.slug + ': ' + error));
    }
    result.redirects = [];
    for (const [path, target] of Object.entries(release.redirects || {})) {
      const response = await request(path, 'manual');
      const location = response.headers.get('location');
      const verified = [301, 308].includes(response.status) && location && new URL(location, release.origin).pathname === target && !sitemapUrls.includes(release.origin + path);
      result.redirects.push({ path, target, status: response.status, location, verified: Boolean(verified) });
      if (!verified) result.errors.push(path + ': expected permanent redirect outside sitemap to ' + target);
    }
  } catch (error) { result.errors.push(errorText(error)); }
  result.status = result.errors.length ? 'failed' : 'passed';
  return result;
}

export async function inspectBrowser(release, baseUrl, output) {
  const result = stage();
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
          const response = await page.goto(new URL('/blogg/' + article.slug, baseUrl).href, { waitUntil: 'networkidle', timeout: 45000 });
          await page.locator('article').first().waitFor();
          const headings = await page.locator('h1').allTextContents();
          const text = normalize(await page.locator('article').first().innerText());
          const renderedRobots = await page.locator('meta[name="robots"],meta[name="googlebot"],meta[name="bingbot"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('content') || '').join(','));
          const imageSource = await page.locator('article img').first().getAttribute('src');
          const checks = {
            slug: article.slug, width: viewport.width, http_status: response?.status(),
            h1: headings.length === 1 && normalize(headings[0]) === article.title,
            title: !article.meta_title || titleMatches(await page.title(), article.meta_title),
            canonical: await page.locator('link[rel="canonical"]').count() === 1 && await page.locator('link[rel="canonical"]').getAttribute('href') === release.origin + '/blogg/' + article.slug,
            description: !article.meta_description || normalize(await page.locator('meta[name="description"]').getAttribute('content')) === article.meta_description,
            indexable: !/\b(?:noindex|none)\b/i.test(renderedRobots + ',' + (response?.headers()['x-robots-tag'] || '')),
            reviewed_text: article.markers_html.every((marker) => text.includes(textOf(marker))),
            hero_matches: Boolean(imageSource) && (!article.cover_image || new URL(imageSource, release.origin).href === new URL(article.cover_image, release.origin).href),
            hero_loaded: await page.locator('article img').first().evaluate((img) => img.complete && img.naturalWidth > 0),
            no_horizontal_overflow: await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
            page_errors: pageErrors,
          };
          checks.verified = checks.http_status === 200 && checks.h1 && checks.title && checks.canonical && checks.description && checks.indexable && checks.reviewed_text && checks.hero_matches && checks.hero_loaded && checks.no_horizontal_overflow && !pageErrors.length;
          result.results.push(checks);
          if (!checks.verified) result.errors.push(article.slug + ': browser check failed at ' + viewport.width + 'px');
          if (output) await page.screenshot({ path: `${output}/${article.slug}-${viewport.width}.png`, fullPage: true });
        } catch (error) { result.errors.push(article.slug + ': browser ' + viewport.width + ': ' + errorText(error)); }
        await page.close();
      }
      await context.close();
    }
  } finally { await browser.close(); }
  result.status = result.errors.length ? 'failed' : 'passed';
  return result;
}

export async function verifyRelease(input, options = {}) {
  const release = prepareRelease(input);
  const baseUrl = options.baseUrl || release.origin;
  const fetchImpl = options.fetchImpl || fetch;
  const report = {
    schema_version: 1, site: release.site, release_id: release.release_id, source_commit: release.source_commit,
    origin: release.origin, base_url: baseUrl, checked_at: '', status: 'failed', live_verified: false,
    manifest_kind: release.schema_version === 1 ? 'reviewed_original' : 'legacy_manual',
    database_verified: false, html_verified: false, browser_verified: false, receipts: [],
    stages: { database: stage(), html: stage(), browser: stage() }, errors: [],
  };
  report.stages.database = await databaseStage(release, options.databaseConfig || {}, fetchImpl);
  if (report.stages.database.status === 'passed' && !options.databaseOnly) {
    const wait = Number(options.waitSeconds || 0);
    if (!Number.isFinite(wait) || wait < 0 || wait > 900) throw new Error('Wait must be between 0 and 900 seconds');
    const deadline = Date.now() + wait * 1000;
    for (;;) {
      report.stages.html = await htmlStage(release, baseUrl, fetchImpl);
      if (report.stages.html.status === 'passed' || Date.now() >= deadline) break;
      console.error('Waiting for published HTML: ' + report.stages.html.errors.join('; '));
      await new Promise((done) => setTimeout(done, Math.min(30000, Math.max(0, deadline - Date.now()))));
    }
    if (report.stages.html.status === 'passed' && options.browser) {
      try { report.stages.browser = await (options.browserRunner || inspectBrowser)(release, baseUrl, options.output); }
      catch (error) { report.stages.browser = { ...stage(), status: 'failed', errors: [errorText(error)] }; }
    }
  }
  report.errors = Object.entries(report.stages).flatMap(([name, value]) => value.errors.map((error) => name + ': ' + error));
  if (!report.errors.length) {
    report.status = report.stages.html.status === 'passed' ? 'html_verified' : 'database_verified';
    if (report.stages.browser.status === 'passed') report.status = new URL(baseUrl).origin === release.origin ? 'live_verified' : 'preview_verified';
  }
  report.live_verified = report.status === 'live_verified';
  report.checked_at = new Date().toISOString();
  report.database_verified = report.stages.database.status === 'passed';
  report.html_verified = report.stages.html.status === 'passed';
  report.browser_verified = report.stages.browser.status === 'passed';
  // Preserve the established report arrays for manual release/update tooling.
  report.database = report.stages.database.results;
  report.pages = report.stages.html.results;
  report.redirects = report.stages.html.redirects || [];
  report.browser = report.stages.browser.results;
  if (report.live_verified && release.schema_version === 1) {
    report.receipts = report.database.map((row) => ({
      canonical_url: release.origin + '/blogg/' + row.slug,
      http_status: report.pages.find((page) => page.slug === row.slug).http_status,
      content_id: row.row_id, content_hash: row.observed_sha256,
      published_at: row.published_at, release_id: report.release_id,
      source_commit: report.source_commit, checked_at: report.checked_at,
      verification_status: report.status,
      database_verified: report.database_verified,
      html_verified: report.html_verified, browser_verified: report.browser_verified,
      evidence: {
        origin: report.origin, base_url: report.base_url, slug: row.slug,
        expected_row_id: row.expected_row_id, expected_sha256: row.expected_sha256,
        source_content_id: row.source_content_id,
        html_blocks_checked: report.pages.find((entry) => entry.slug === row.slug)?.blocks_checked,
        browser_viewports: report.browser.filter((entry) => entry.slug === row.slug && entry.verified).map((entry) => entry.width),
        errors: [],
      },
    }));
  }
  return report;
}

async function main() {
  const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const releasePath = option('release') || 'content/editorial/live-release.json';
  const output = option('output') || 'artifacts/editorial-live';
  await mkdir(output, { recursive: true });
  const release = JSON.parse(await readFile(releasePath, 'utf8'));
  const report = await verifyRelease(release, {
    databaseConfig: { url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_PUBLISHABLE_KEY }, baseUrl: option('base-url'), output,
    waitSeconds: option('wait'), databaseOnly: process.argv.includes('--database-only'), browser: process.argv.includes('--browser'),
  });
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2) + '\n');
  console.log('EDITORIAL_LIVE:' + JSON.stringify(report));
  if (report.errors.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(errorText(error)); process.exitCode = 1; });
}
