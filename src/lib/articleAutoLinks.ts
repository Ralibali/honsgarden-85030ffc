import { shopMerchantFromHref } from '@/lib/adtractionShopLinks';
import { escapeRegExp, isDiscouragedMention, LETTER, mapArticleText } from '@/lib/articleText';

/**
 * Automatic glossary and internal links in article text.
 *
 * Internal links use phrases of at least two words: the part of another
 * article's title before a dash, and its slug read as words ("kläcka ägg"
 * matches the slug klacka-agg). Single words taken from titles ("friska",
 * "faktiskt", "hönshuset") gave links whose text did not describe the target,
 * so single words are never link texts. An article that already links to a
 * post gets no second link to it.
 */

export interface InternalLinkPost {
  slug: string;
  title: string;
}

export interface GlossaryLink {
  keyword: string;
  url: string;
  rel: string;
}

const LINK_CLASS = 'text-primary underline underline-offset-2 hover:opacity-80 transition-opacity';

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function phrasePattern(phrase: string, flags = 'iu'): RegExp {
  return new RegExp(`(?<!${LETTER})(${escapeRegExp(phrase)})(?!${LETTER})`, flags);
}

const wordCount = (value: string) => value.split(/\s+/).filter(Boolean).length;

/** "Kläcka ägg" → "Klacka agg". Keeps the length, so a match maps back to the text. */
export function foldDiacritics(value: string): string {
  return value.replace(/[\u0080-\uffff]/g, (char) => {
    const base = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return base.length === 1 ? base : char;
  });
}

function foldedPhrasePattern(phrase: string): RegExp {
  const words = foldDiacritics(phrase).trim().split(/\s+/).map(escapeRegExp);
  return new RegExp(`(?<!${LETTER})${words.join('\\s+')}(?!${LETTER})`, 'iu');
}

export function internalLinkPhrases(posts: InternalLinkPost[]): { phrase: string; slug: string; title: string }[] {
  const phrases: { phrase: string; slug: string; title: string }[] = [];
  for (const post of posts) {
    const head = post.title.split(/\s*[–—|]\s*/)[0]?.trim() ?? '';
    if (wordCount(head) >= 2) phrases.push({ phrase: head, slug: post.slug, title: post.title });
    const slugPhrase = post.slug.replace(/-/g, ' ').trim();
    if (wordCount(slugPhrase) >= 2 && slugPhrase.toLowerCase() !== head.toLowerCase()) {
      phrases.push({ phrase: slugPhrase, slug: post.slug, title: post.title });
    }
  }
  return phrases.sort((a, b) => b.phrase.length - a.phrase.length);
}

/** Slugs the article already links to, relative or absolute. */
export function linkedBlogSlugs(html: string): Set<string> {
  const slugs = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)) {
    const path = match[1].replace(/^https?:\/\/[^/]+/i, '');
    const slug = path.match(/^\/blogg\/([a-z0-9-]+)\/?(?:[?#].*)?$/i)?.[1];
    if (slug) slugs.add(slug.toLowerCase());
  }
  return slugs;
}

export function linkInternalMentions(
  html: string,
  posts: InternalLinkPost[],
  { currentSlug, max = 5 }: { currentSlug?: string; max?: number } = {},
): string {
  if (!html || posts.length === 0 || max <= 0) return html;
  const linked = linkedBlogSlugs(html);
  if (currentSlug) linked.add(currentSlug.toLowerCase());
  const phrases = internalLinkPhrases(posts)
    .filter((entry) => !linked.has(entry.slug.toLowerCase()))
    .map((entry) => ({ ...entry, pattern: foldedPhrasePattern(entry.phrase) }));
  let count = 0;

  return mapArticleText(html, (text) => {
    if (count >= max) return text;
    const folded = foldDiacritics(text);
    for (const entry of phrases) {
      if (linked.has(entry.slug.toLowerCase())) continue;
      const found = folded.match(entry.pattern);
      if (!found || found.index == null) continue;
      const word = text.slice(found.index, found.index + found[0].length);
      linked.add(entry.slug.toLowerCase());
      count += 1;
      const anchor = `<a href="/blogg/${entry.slug}" class="${LINK_CLASS}" title="${escapeAttribute(entry.title)}">${word}</a>`;
      // One link per text node; the next node continues with the remaining phrases.
      return `${text.slice(0, found.index)}${anchor}${text.slice(found.index + word.length)}`;
    }
    return text;
  });
}

const AD_NETWORK_HOST = /(?:^|\.)(?:awin1\.com|addrevenue\.io|adtraction\.(?:com|net|se)|tradedoubler\.com)$/i;

/**
 * Ads: rel="sponsored", a shop the site has an affiliate deal with (the page
 * turns those hrefs into paid links later) or an affiliate network.
 */
export function isAdvertisingLink({ url, rel }: Pick<GlossaryLink, 'url' | 'rel'>): boolean {
  if (/(?:^|\s)sponsored(?:\s|$)/i.test(rel)) return true;
  if (shopMerchantFromHref(url)) return true;
  try {
    return AD_NETWORK_HOST.test(new URL(url.replace(/&amp;/g, '&')).hostname);
  } catch {
    return false;
  }
}

/**
 * Glossary keywords chosen for the article become links, the longest first and
 * each keyword once. Ads skip mentions that advise against the product.
 */
export function linkGlossaryMentions(html: string, glossary: GlossaryLink[]): string {
  if (!html || glossary.length === 0) return html;
  const entries = [...glossary].sort((a, b) => b.keyword.length - a.keyword.length);
  const done = new Set<string>();

  return mapArticleText(html, (text, before) => {
    for (const entry of entries) {
      const key = entry.keyword.toLowerCase();
      if (done.has(key)) continue;
      const sponsored = isAdvertisingLink(entry);
      const found = [...text.matchAll(phrasePattern(entry.keyword, 'giu'))].find((match) => match.index != null
        && !(sponsored && isDiscouragedMention(`${before}${text.slice(0, match.index)}`, text.slice(match.index + match[1].length))));
      if (!found || found.index == null) continue;
      done.add(key);
      const word = found[1];
      const anchor = `<a href="${escapeAttribute(entry.url)}" target="_blank" rel="${escapeAttribute(entry.rel)}" class="${LINK_CLASS}" title="${escapeAttribute(entry.keyword)}">${word}</a>`;
      return `${text.slice(0, found.index)}${anchor}${text.slice(found.index + word.length)}`;
    }
    return text;
  });
}
