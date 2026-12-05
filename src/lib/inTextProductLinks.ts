import { matchSmartProducts, normalizeAffiliateText, type SmartAffiliateProduct } from '@/lib/smartAffiliate';
import { escapeRegExp, isDiscouragedMention, LETTER, mapArticleText } from '@/lib/articleText';

/**
 * Turns the first mention of a concrete product type in article text
 * ("vattenautomat", "värmelampa" …) into a tracked link to the best matching
 * product in the catalog. Only product nouns are linked, never generic words,
 * and never inside headings, existing links, captions or code. A mention in a
 * sentence that advises against the product ("inte en värmelampa") is skipped;
 * a later neutral mention can still be linked.
 */

/** Product nouns worth linking. Longer, more specific terms first. */
export const IN_TEXT_PRODUCT_TERMS = [
  'automatisk hönslucka', 'automatisk lucköppnare', 'lucköppnare',
  'uppvärmd vattenautomat', 'vattenautomat', 'vattenkopp', 'vattennippel', 'värmeplatta', 'värmelampa',
  'foderautomat', 'fodertråg', 'fodertunna', 'fodersilo',
  'snäckskal', 'ostronskal',
  'äggkläckningsmaskin', 'kläckmaskin', 'äggkläckare', 'ruvmaskin', 'ägglampa',
  'värprede', 'hönsnät', 'elstängselnät', 'elstängsel', 'rastgård', 'startset',
] as const;

// Same inflections as the matching engine ("vattenautomaten", "värmelamporna").
const SUFFIX = '(?:en|et|er|ar|or|na|n|t|a|s|erna|arna|orna|ens|ets)?';

function stem(term: string): string {
  // "värmelampa" → "värmelamp" so "värmelampor" also matches.
  return term.endsWith('a') ? term.slice(0, -1) : term;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Products named after this term ("Värprede Poppis" for "värprede"). Only when
 * none exists do products that merely list it as a keyword qualify, so a
 * hönshus with "värprede" in its keywords never wins a "värprede" mention.
 */
function candidatesFor(term: string, catalog: SmartAffiliateProduct[]): SmartAffiliateProduct[] {
  const normalized = normalizeAffiliateText(term);
  const named = catalog.filter((product) => normalizeAffiliateText(product.name).includes(normalized));
  if (named.length > 0) return named;
  return catalog.filter((product) => (product.keywords ?? []).some((keyword) => normalizeAffiliateText(keyword) === normalized));
}

export function maxInTextProductLinks(html: string): number {
  const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.min(3, Math.max(1, Math.floor(words / 350)));
}

export function linkProductMentions(
  html: string,
  catalog: SmartAffiliateProduct[],
  { slug, title, max = maxInTextProductLinks(html) }: { slug: string; title: string; max?: number },
): string {
  if (!html || catalog.length === 0 || max <= 0) return html;

  const used = new Set<string>();
  const linkedTerms = new Set<string>();
  let linked = 0;

  return mapArticleText(html, (text, before) => {
    if (linked >= max) return text;
    for (const term of IN_TEXT_PRODUCT_TERMS) {
      if (linked >= max) break;
      if (linkedTerms.has(term)) continue;
      const pattern = new RegExp(`(?<!${LETTER})(${escapeRegExp(stem(term))}${term.endsWith('a') ? `(?:a|or|orna|an|ans)?` : SUFFIX})(?!${LETTER})`, 'giu');
      const found = [...text.matchAll(pattern)].find((match) => match.index != null
        && !isDiscouragedMention(`${before}${text.slice(0, match.index)}`, text.slice(match.index + match[1].length)));
      if (!found || found.index == null) continue;
      const [product] = matchSmartProducts(
        candidatesFor(term, catalog),
        { slug, title, heading: term, text },
        1,
        used,
      );
      if (!product) continue;

      const word = found[1];
      const anchor = `<a href="${escapeAttribute(product.trackingUrl)}" target="_blank" rel="sponsored noopener" data-intext-product="${escapeAttribute(product.id)}" title="${escapeAttribute(`${product.name} – annonslänk`)}">${word}</a>`;
      used.add(product.id);
      linkedTerms.add(term);
      linked += 1;
      // The rest of this text node now contains an anchor; continue with the next node.
      return `${text.slice(0, found.index)}${anchor}${text.slice(found.index + word.length)}`;
    }
    return text;
  });
}
