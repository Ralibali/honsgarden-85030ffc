#!/usr/bin/env node
/** Build a reproducible release from reviewed article sources; never publishes. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { validateArticle } from './editorial-publisher.mjs';

export const sha256 = (value) => createHash('sha256').update(value, 'utf8').digest('hex');
export function stableArticleId(site, contentId) {
  const hex = sha256(`${site}:${contentId}`);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
export const normalize = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sourcePattern = /^content\/editorial\/articles\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;

export function articleSlugsFromPaths(paths) {
  return [...new Set(paths.map((path) => sourcePattern.exec(path)?.[1]).filter(Boolean))].sort();
}

export function parseSlugs(value) {
  const slugs = value.split(',').map((slug) => slug.trim());
  if (!slugs.length || slugs.some((slug) => !slugPattern.test(slug))) throw new Error('Provide valid comma-separated article slugs');
  return [...new Set(slugs)].sort();
}

export function releaseIdentity(release) {
  const { release_id: _releaseId, ...payload } = release;
  return sha256(JSON.stringify(payload));
}

export function createRelease(articles, config, sourceCommit, now = new Date()) {
  if (!/^[a-f0-9]{40}$/.test(sourceCommit)) throw new Error('A full source commit SHA is required');
  if (!articles.length) throw new Error('Cannot verify an empty editorial release');
  const origin = new URL(config.origin);
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/') throw new Error('A canonical HTTPS site origin is required');
  const seen = new Set();
  const entries = articles.map((article) => {
    validateArticle(article, config, now);
    if (seen.has(article.slug)) throw new Error('Duplicate release slug: ' + article.slug);
    seen.add(article.slug);
    const fragment = JSDOM.fragment(article.content_html);
    // Every substantive block is checked. A changed middle paragraph must not pass
    // merely because the introduction and ending still match an old deployment.
    const markers = [...fragment.children].filter((node) => normalize(node.textContent)).map((node) => node.outerHTML);
    if (markers.length < 3) throw new Error(article.slug + ': insufficient reviewed content');
    const internalLinks = [...fragment.querySelectorAll('a[href]')].map((link) => new URL(link.getAttribute('href'), origin));
    const ctaPaths = [...new Set(internalLinks.filter((url) => url.origin === origin.origin).map((url) => url.pathname + url.search + url.hash))].sort();
    let description = article.description;
    const limit = config.html_description_max_length;
    if (limit !== undefined) {
      if (!Number.isInteger(limit) || limit < 60 || limit > 180) throw new Error('Invalid HTML description length');
      description = normalize(JSDOM.fragment(description).textContent);
      if (description.length > limit) description = description.slice(0, limit - 1).replace(/\s+\S*$/, '') + '…';
    }
    return {
      slug: article.slug,
      row_id: stableArticleId(config.site, article.content_id),
      content_id: article.content_id,
      title: article.title,
      meta_title: article.title,
      meta_description: description,
      database_description: article.description,
      published_at: article.published_at,
      sha256: sha256(article.content_html),
      markers_html: markers,
      cta_paths: ctaPaths,
      cover_image: article.cover_image,
      source: `content/editorial/articles/${article.slug}.json`,
    };
  }).sort((a, b) => a.slug.localeCompare(b.slug, 'en'));
  const release = { schema_version: 1, site: config.site, origin: origin.origin, source_commit: sourceCommit, articles: entries, redirects: {} };
  return { ...release, release_id: releaseIdentity(release) };
}

export async function main(args = process.argv.slice(2)) {
  const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (args.some((arg) => !/^--(?:base|slugs)=/.test(arg))) throw new Error('Supported options: --base=<commit> or --slugs=a,b');
  if (option('base') && option('slugs')) throw new Error('Choose --base or --slugs, not both');
  const config = JSON.parse(await readFile('content/editorial/config.json', 'utf8'));
  const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  let slugs;
  if (option('base')) {
    const base = option('base');
    if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('Base must be a full Git commit SHA');
    const paths = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', base, 'HEAD', '--', 'content/editorial/articles/'], { encoding: 'utf8' }).trim().split('\n');
    slugs = articleSlugsFromPaths(paths);
    if (!slugs.length) {
      // This is a skip record, NOT a release or a successful live verification.
      process.stdout.write(JSON.stringify({ schema_version: 1, site: config.site, source_commit: sourceCommit, status: 'skipped', reason: 'no_changed_article_sources' }, null, 2) + '\n');
      return;
    }
  } else if (option('slugs')) slugs = parseSlugs(option('slugs'));
  else slugs = articleSlugsFromPaths((await readdir('content/editorial/articles')).map((file) => 'content/editorial/articles/' + file));
  const articles = await Promise.all(slugs.map(async (slug) => {
    const path = `content/editorial/articles/${slug}.json`;
    const source = await readFile(path, 'utf8');
    let committed;
    try { committed = execFileSync('git', ['show', `${sourceCommit}:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch { throw new Error('Commit the reviewed article before generating release evidence: ' + slug); }
    if (source !== committed) throw new Error('Reviewed article differs from source_commit; commit it before verification: ' + slug);
    const article = JSON.parse(source);
    if (article.slug !== slug) throw new Error('Article filename does not match slug: ' + slug);
    return article;
  }));
  process.stdout.write(JSON.stringify(createRelease(articles, config, sourceCommit), null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
