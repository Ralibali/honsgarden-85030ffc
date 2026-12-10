import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { articleSlugsFromPaths, createRelease, parseSlugs, releaseIdentity, stableArticleId } from './editorial-release.mjs';

const config = JSON.parse(await readFile(new URL('../content/editorial/config.json', import.meta.url)));
const files = (await readdir(new URL('../content/editorial/articles/', import.meta.url))).filter((name) => name.endsWith('.json')).sort();
const source = JSON.parse(await readFile(new URL('../content/editorial/articles/' + files[0], import.meta.url)));
const commit = 'a'.repeat(40);

test('release identity is stable and bound to source commit and reviewed content', () => {
  const first = createRelease([source], config, commit);
  assert.deepEqual(createRelease([source], config, commit), first);
  assert.equal(first.release_id, releaseIdentity(first));
  assert.equal(first.articles[0].row_id, stableArticleId(config.site, source.content_id));
  assert.equal(first.articles[0].content_id, source.content_id);
  assert.notEqual(stableArticleId(config.site, source.content_id), stableArticleId('another-site', source.content_id));
  assert.notEqual(createRelease([source], config, 'b'.repeat(40)).release_id, first.release_id);
  const changed = { ...source, content_html: source.content_html.replace('<p>', '<p>En granskad ändring. ') };
  assert.notEqual(createRelease([changed], config, commit).release_id, first.release_id);
  assert.notEqual(createRelease([changed], config, commit).articles[0].sha256, first.articles[0].sha256);
});

test('all reviewed blocks and internal links are in the release', () => {
  const release = createRelease([source], config, commit);
  assert.ok(release.articles[0].markers_html.length > 3);
  assert.ok(release.articles[0].cta_paths.includes(source.cta_path));
  assert.equal(release.articles[0].source, `content/editorial/articles/${source.slug}.json`);
});

test('empty releases, unreviewed sources and duplicate slugs cannot produce verification evidence', () => {
  assert.throws(() => createRelease([], config, commit), /empty/);
  assert.throws(() => createRelease([{ ...source, status: 'draft' }], config, commit), /checked before publication/);
  assert.throws(() => createRelease([source, source], config, commit), /Duplicate/);
  assert.throws(() => createRelease([source], config, 'HEAD'), /full source commit/);
});

test('selection excludes queued drafts and rejects path traversal', () => {
  assert.deepEqual(articleSlugsFromPaths([
    'content/editorial/articles/one-guide.json', 'content/editorial/queue/two-guide.json',
    'content/editorial/articles/one-guide.json', 'scripts/editorial-publisher.mjs',
    'content/editorial/articles/../config.json',
  ]), ['one-guide']);
  assert.deepEqual(parseSlugs('two-guide, one-guide,two-guide'), ['one-guide', 'two-guide']);
  assert.throws(() => parseSlugs('../config'), /valid/);
  assert.throws(() => parseSlugs('one-guide,'), /valid/);
});

test('push selection reads committed article changes and distinguishes no-op from live proof', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'editorial-release-'));
  const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const cli = (...args) => execFileSync(process.execPath, [fileURLToPath(new URL('./editorial-release.mjs', import.meta.url)), ...args], { cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await mkdir(join(directory, 'content/editorial/articles'), { recursive: true });
    await writeFile(join(directory, 'content/editorial/config.json'), JSON.stringify(config));
    const path = join(directory, 'content/editorial/articles', source.slug + '.json');
    await writeFile(path, JSON.stringify(source));
    git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=Editorial test', '-c', 'user.email=editorial-test@example.invalid', 'commit', '-qm', 'Initial source');
    const before = git('rev-parse', 'HEAD');
    await writeFile(path, JSON.stringify({ ...source, content_html: source.content_html.replace('<p>', '<p>En granskad ändring. ') }));
    git('add', '.');
    git('-c', 'user.name=Editorial test', '-c', 'user.email=editorial-test@example.invalid', 'commit', '-qm', 'Reviewed article change');
    const head = git('rev-parse', 'HEAD');
    const selected = JSON.parse(cli('--base=' + before));
    assert.equal(selected.source_commit, head);
    assert.deepEqual(selected.articles.map((article) => article.slug), [source.slug]);
    const skipped = JSON.parse(cli('--base=' + head));
    assert.equal(skipped.status, 'skipped');
    assert.equal(skipped.release_id, undefined);
    await writeFile(path, JSON.stringify(source));
    assert.throws(() => cli('--slugs=' + source.slug), (error) => String(error.stderr).includes('differs from source_commit'));
  } finally { await rm(directory, { recursive: true, force: true }); }
});


test('original description stays complete unless the destination explicitly has an HTML limit', () => {
  const description = 'En utförlig artikelbeskrivning med kontrollerade uppgifter. '.repeat(3).slice(0, 170);
  assert.ok(description.length > 160);
  const full = createRelease([{ ...source, description }], { ...config, html_description_max_length: undefined }, commit);
  assert.equal(full.articles[0].meta_description, description);
  assert.equal(full.articles[0].database_description, description);
});
