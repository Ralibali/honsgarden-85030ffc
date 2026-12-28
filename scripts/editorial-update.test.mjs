import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { prepareRelease } from './editorial-live-checks.mjs';
import { hash, listUpdates, readUpdate, releaseEntry, updateRelease, updateSql, validateUpdate } from './editorial-update.mjs';

const config = JSON.parse(await readFile('content/editorial/config.json', 'utf8'));
// A full update: corrections may be shorter and link less.
const slug = (await listUpdates()).find((name) => name === 'bygga-honshus');
const update = await readUpdate(slug);
const withNext = (next) => ({ ...update, next });

test('stored updates pass and keep the exported text', () => {
  const result = validateUpdate(update, config);
  assert.equal(result.previousSha256, hash(update.previous));
  assert.ok(result.words >= 900);
});

test('a changed previous text or unsupported claims are rejected', () => {
  assert.throws(() => validateUpdate({ ...update, previous: `${update.previous} ` }, config), /sha256 mismatch/);
  assert.throws(() => validateUpdate(withNext(update.next.replace('</p>', ' Vi har testat alla modeller.</p>')), config), /unsupported test or experience claim/);
  assert.throws(() => validateUpdate(withNext(`${update.next}<p><a href="https://unreviewed.example/">länk</a></p>`), config), /not in source_urls/);
  assert.throws(() => validateUpdate(withNext(`${update.next}<p onclick="x()">x</p>`), config), /unsafe attribute/);
});

test('approved merchants may be linked, they become tracked links when rendered', () => {
  assert.doesNotThrow(() => validateUpdate(withNext(`${update.next}<p><a href="https://www.p-lindberg.se/">P-Lindberg</a></p>`), config));
});

test('the SQL only updates a row that still holds the exported text', () => {
  const sql = updateSql(update, config);
  assert.match(sql, /IF current_hash <> incoming->>'previous_sha256' THEN\s+RAISE EXCEPTION 'Content update conflict/);
  assert.match(sql, /Content update already applied/);
  assert.match(sql, /FOR UPDATE/);
  assert.equal(sql.match(/UPDATE public\.blog_posts SET/g)?.length, 1);
  assert.doesNotMatch(sql, /INSERT INTO|DELETE FROM|ON CONFLICT/i);
  assert.ok(sql.includes(hash(update.previous)));
});

test('the release for live verification looks for new text, the reviewed hash and internal links', () => {
  const entry = releaseEntry(update, config);
  assert.equal(entry.sha256, hash(update.next));
  assert.equal(entry.title, update.meta.next.title);
  assert.equal(entry.meta_title, update.meta.next.meta_title);
  assert.ok(entry.markers_html.length >= 1 && entry.markers_html.length <= 3);
  const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const previousText = text(update.previous);
  for (const marker of entry.markers_html) {
    assert.ok(text(update.next).includes(text(marker)), 'marker comes from the new text');
    assert.ok(!previousText.includes(text(marker)), 'marker is not in the old text, so a stale build fails');
  }
  assert.ok(entry.cta_paths.length >= 2);
  assert.ok(entry.cta_paths.every((path) => path.startsWith('/') && !path.startsWith('//')));
  assert.equal(new Set(entry.cta_paths).size, entry.cta_paths.length);
  const release = updateRelease([update], config);
  assert.equal(release.origin, config.origin);
  assert.deepEqual(release.redirects, {});
});

test('an update whose paragraphs all exist in the old text cannot be verified live', () => {
  const previous = `${update.next}<p>Ett äldre stycke som bara fanns i den gamla texten.</p>`;
  const stale = { ...update, previous, meta: { ...update.meta, previous_sha256: hash(previous) } };
  assert.throws(() => releaseEntry(stale, config), /no new paragraph/);
});

const correct = (previous, next, source_urls = []) => ({
  slug, previous, next, meta: { ...update.meta, kind: 'correction', previous_sha256: hash(previous), source_urls },
});

test('a correction may be short and keep links that were already published', () => {
  const previous = '<p>Fel uppgift. <a href="https://old-shop.example/">Butik</a></p>';
  const next = '<p>Rätt uppgift. <a href="https://old-shop.example/">Butik</a></p>';
  assert.doesNotThrow(() => validateUpdate(correct(previous, next), config));
  assert.throws(() => validateUpdate(correct(previous, `${next}<a href="https://unreviewed.example/">ny</a>`), config), /not in source_urls/);
  assert.throws(() => validateUpdate(correct(previous, `${next}<p>Bäst i test.</p>`), config), /unsupported test or experience claim/);
  assert.throws(() => validateUpdate(correct(previous, next, ['https://source.example/']), config), /source not cited/);
});

test('Markdown articles are checked and verified as they are rendered', () => {
  const previous = 'Registreringen är gratis för alla hönsägare i hela landet.';
  const next = 'Registreringen har en [årsavgift](/blogg/regler-hons-sverige) för alla hönsägare i landet.';
  assert.throws(() => validateUpdate(correct(previous, `${next} [ny](https://unreviewed.example/)`), config), /not in source_urls/);
  assert.throws(() => validateUpdate(correct(previous, `${next} [x](javascript:alert)`), config), /unsafe link/);
  const entry = releaseEntry(correct(previous, next), config);
  assert.match(entry.markers_html[0], /årsavgift<\/a>/);
  assert.deepEqual(entry.cta_paths, ['/blogg/regler-hons-sverige']);
  assert.equal(entry.correction, true);
  assert.doesNotThrow(() => prepareRelease(updateRelease([correct(previous, next)], config)));
  assert.throws(() => prepareRelease({ ...updateRelease([correct(previous, next)], config), articles: [{ ...entry, correction: false }] }), /missing reviewed content/);
});
