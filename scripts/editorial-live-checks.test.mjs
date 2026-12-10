import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { createRelease, releaseIdentity } from './editorial-release.mjs';
import { inspectArticleHtml, prepareRelease, robotsAllows, validateRelease, verifyPublishedRow } from './editorial-live-checks.mjs';
import { verifyRelease } from './verify-editorial-live.mjs';

const config = JSON.parse(await readFile(new URL('../content/editorial/config.json', import.meta.url)));
const files = (await readdir(new URL('../content/editorial/articles/', import.meta.url))).filter((name) => name.endsWith('.json')).sort();
const source = JSON.parse(await readFile(new URL('../content/editorial/articles/' + files[0], import.meta.url)));
const release = createRelease([source], config, 'a'.repeat(40));
const article = release.articles[0];
const canonical = release.origin + '/blogg/' + article.slug;
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const htmlFor = (content = source.content_html) => `<html><head><title>${escape(article.meta_title)}</title><meta name="description" content="${escape(article.meta_description)}"><link rel="canonical" href="${canonical}"></head><body><article><h1>${escape(article.title)}</h1><img src="${source.cover_image}" alt="Artikelbild">${content}</article></body></html>`;
const htmlOptions = (html = htmlFor()) => ({ html, origin: release.origin, robots: 'User-agent: *\nAllow: /\n', sitemapUrls: [canonical] });
const row = { ...source, id: article.row_id, content: source.content_html, is_published: true, meta_title: source.title, meta_description: source.description, updated_at: '2026-12-10T12:00:00Z' };

test('database gate compares actual content, metadata and publication state', () => {
  assert.equal(verifyPublishedRow(article, row).verified, true);
  assert.equal(verifyPublishedRow(article, { ...row, id: '00000000-0000-4000-a000-000000000000' }).verified, false);
  assert.equal(verifyPublishedRow(article, { ...row, content: '<p>Older text</p>' }).verified, false);
  assert.equal(verifyPublishedRow(article, { ...row, is_published: false }).verified, false);
  assert.equal(verifyPublishedRow(article, { ...row, meta_description: 'Different metadata' }).verified, false);
  assert.equal(verifyPublishedRow(article, { ...row, meta_description: null, excerpt: source.description }).verified, false);
  assert.equal(verifyPublishedRow(article, null, 401).verified, false);
});

test('HTML gate rejects missing middle content even with a correct title and hydration data', () => {
  assert.equal(inspectArticleHtml(article, htmlOptions()).verified, true);
  const missingBlock = article.markers_html[Math.floor(article.markers_html.length / 2)];
  const stale = source.content_html.replace(missingBlock, '<p>En äldre version av stycket.</p>');
  assert.notEqual(stale, source.content_html);
  const html = htmlFor(stale).replace('</article>', `<script type="application/json">${JSON.stringify(source.content_html)}</script></article>`);
  assert.equal(inspectArticleHtml(article, htmlOptions(html)).verified, false);
  assert.equal(inspectArticleHtml(article, htmlOptions(htmlFor('<div hidden>' + source.content_html + '</div>'))).verified, false);
});

test('HTML gate rejects wrong canonical, noindex, missing sitemap and blocked Googlebot', () => {
  const cases = [
    htmlOptions(htmlFor().replace(`href="${canonical}"`, `href="${release.origin}/"`)),
    { ...htmlOptions(), xRobotsTag: 'noindex' },
    { ...htmlOptions(), sitemapUrls: [] },
    { ...htmlOptions(), robots: 'User-agent: Googlebot\nDisallow: /blogg/\nUser-agent: *\nAllow: /' },
  ];
  for (const options of cases) assert.equal(inspectArticleHtml(article, options).verified, false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /blogg/\nAllow: /blogg/allowed', '/blogg/allowed', 'Googlebot'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /blogg/*?draft=$', '/blogg/test?draft=', 'Bingbot'), false);
});

test('empty releases and tampered review manifests fail before a request', () => {
  const empty = { ...release, articles: [] };
  empty.release_id = releaseIdentity(empty);
  assert.throws(() => validateRelease(empty), /empty/);
  assert.throws(() => validateRelease({ ...release, articles: [{ ...article, title: 'Unreviewed title' }] }), /identity/);
});

function fakeFetch({ wrongDatabase = false, missingContent = false } = {}) {
  const calls = [];
  const fetchImpl = async (target) => {
    const url = new URL(target);
    calls.push(url.href);
    if (url.pathname === '/rest/v1/blog_posts') return Response.json([{ ...row, content: wrongDatabase ? 'wrong text' : row.content }]);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /');
    if (url.pathname === '/sitemap.xml') return new Response(`<urlset><url><loc>${canonical}</loc></url></urlset>`);
    if (url.pathname === '/blogg/' + article.slug) return new Response(htmlFor(missingContent ? '<p>Old content</p>' : undefined));
    if (url.pathname === article.cover_image) return new Response('image', { headers: { 'content-type': 'image/jpeg' } });
    return new Response('<html><body><h1>En fungerande målsida</h1></body></html>');
  };
  return { calls, fetchImpl };
}
const databaseConfig = { url: 'https://database.example', key: 'public-test-key' };
const passedBrowser = async () => ({ status: 'passed', results: [{ slug: article.slug, width: 1440, verified: true }, { slug: article.slug, width: 390, verified: true }], errors: [] });

test('database mismatch stops before any live-page request and produces failed evidence', async () => {
  const fake = fakeFetch({ wrongDatabase: true });
  const report = await verifyRelease(release, { ...fake, databaseConfig, browser: true, browserRunner: passedBrowser });
  assert.equal(report.status, 'failed');
  assert.equal(report.live_verified, false);
  assert.equal(report.stages.html.status, 'not_run');
  assert.equal(fake.calls.length, 1);
});

test('HTML mismatch and browser failure cannot produce live_verified', async () => {
  const stale = await verifyRelease(release, { ...fakeFetch({ missingContent: true }), databaseConfig, browser: true, browserRunner: passedBrowser });
  assert.equal(stale.status, 'failed');
  assert.equal(stale.stages.browser.status, 'not_run');
  const failed = await verifyRelease(release, { ...fakeFetch(), databaseConfig, browser: true, browserRunner: async () => ({ status: 'failed', results: [], errors: ['Hydration lost reviewed text'] }) });
  assert.equal(failed.live_verified, false);
  assert.equal(failed.status, 'failed');
});

test('database-only, HTML-only and preview checks stay distinct from live verification', async () => {
  const database = await verifyRelease(release, { ...fakeFetch(), databaseConfig, databaseOnly: true });
  assert.equal(database.status, 'database_verified');
  assert.equal(database.live_verified, false);
  assert.equal(database.database_verified, true);
  assert.equal(database.html_verified, false);
  assert.deepEqual(database.receipts, []);
  const html = await verifyRelease(release, { ...fakeFetch(), databaseConfig });
  assert.equal(html.status, 'html_verified');
  assert.equal(html.live_verified, false);
  const preview = await verifyRelease(release, { ...fakeFetch(), databaseConfig, baseUrl: 'http://localhost:4173', browser: true, browserRunner: passedBrowser });
  assert.equal(preview.status, 'preview_verified');
  assert.equal(preview.live_verified, false);
  const live = await verifyRelease(release, { ...fakeFetch(), databaseConfig, browser: true, browserRunner: passedBrowser });
  assert.equal(live.status, 'live_verified');
  assert.equal(live.live_verified, true);
  assert.equal(live.release_id, release.release_id);
  assert.equal(live.source_commit, release.source_commit);
  assert.equal(live.browser_verified, true);
  assert.equal(live.receipts.length, 1);
  assert.equal(live.receipts[0].content_id, row.id);
  assert.equal(live.receipts[0].http_status, 200);
  assert.equal(live.receipts[0].content_hash, article.sha256);
  assert.equal(live.receipts[0].published_at, source.published_at);
  assert.ok(JSON.stringify(live.receipts[0]).length < 16000);
  assert.deepEqual(preview.receipts, []);
});


test('legacy manual releases retain redirect checks without coordinator receipts', async () => {
  const legacyArticle = { slug: article.slug, title: article.title, sha256: article.sha256, markers_html: article.markers_html, cta_paths: article.cta_paths };
  const legacy = { origin: release.origin, articles: [legacyArticle], redirects: { '/old-guide': '/blogg/' + article.slug } };
  assert.equal(prepareRelease(legacy).schema_version, 0);
  const fake = fakeFetch();
  const fetchImpl = (url, options) => new URL(url).pathname === '/old-guide'
    ? Promise.resolve(new Response(null, { status: 301, headers: { location: '/blogg/' + article.slug } }))
    : fake.fetchImpl(url, options);
  const report = await verifyRelease(legacy, { databaseConfig, fetchImpl, browser: true, browserRunner: passedBrowser });
  assert.equal(report.status, 'live_verified');
  assert.equal(report.manifest_kind, 'legacy_manual');
  assert.equal(report.redirects[0].verified, true);
  assert.deepEqual(report.receipts, []);
  const bad = await verifyRelease(legacy, { databaseConfig, ...fakeFetch() });
  assert.equal(bad.status, 'failed');
});
