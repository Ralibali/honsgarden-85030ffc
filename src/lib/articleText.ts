/**
 * Shared helpers for the automatic links in article text: in-text product
 * links, glossary links and internal links.
 */

/** Never link inside these elements (headings, table headers, captions, code, links). */
export const SKIP_TAGS = new Set(['a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'th', 'caption', 'figcaption', 'code', 'pre', 'button', 'summary', 'script', 'style']);

/** A new block starts a new context for the words before a mention. */
const BLOCK_TAGS = new Set([
  'p', 'li', 'ul', 'ol', 'div', 'section', 'article', 'aside', 'blockquote', 'table', 'caption', 'tr', 'td', 'th',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'hr', 'figure', 'figcaption', 'dl', 'dt', 'dd', 'details', 'summary', 'pre',
]);

export const LETTER = '[\\p{L}\\p{N}]';

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Calls `visit` for every text node outside SKIP_TAGS. `before` is the text of
 * the same block that precedes the node, including text inside inline links,
 * so a sentence split by markup still reads as one sentence.
 */
export function mapArticleText(html: string, visit: (text: string, before: string) => string): string {
  const skipStack: string[] = [];
  let carry = '';
  return html.replace(/(<[^>]+>)|([^<]+)/g, (segment, tag: string | undefined, text: string | undefined) => {
    if (tag) {
      const match = tag.match(/^<\s*(\/)?\s*([a-z0-9]+)/i);
      if (match) {
        const name = match[2].toLowerCase();
        if (BLOCK_TAGS.has(name)) carry = '';
        if (SKIP_TAGS.has(name) && !/\/>$/.test(tag)) {
          if (match[1]) {
            const index = skipStack.lastIndexOf(name);
            if (index >= 0) skipStack.splice(index, 1);
          } else {
            skipStack.push(name);
          }
        }
      }
      return segment;
    }
    if (!text) return segment;
    const before = carry;
    carry = `${carry}${text}`.slice(-400);
    if (skipStack.length > 0) return segment;
    return visit(text, before);
  });
}

// "inte en värmelampa", "ingen värmelampa", "utan värmelampa", "i stället för en värmelampa":
// a negation at most two words before the mention, in the same clause.
const NEGATION_BEFORE = new RegExp(
  `(?:^|[^\\p{L}\\p{N}])(?:inte|ingen|inget|inga|aldrig|ej|utan|varken|i stället för|istället för|hellre än)(?:\\s+${LETTER}+){0,2}\\s*$`,
  'iu',
);
// Verbs and adjectives that advise against something anywhere in the clause.
const DISCOURAGING = new RegExp(
  `(?:^|[^\\p{L}\\p{N}])(?:undvik${LETTER}*|avråd${LETTER}*|olämplig${LETTER}*|farlig${LETTER}*|onödig${LETTER}*|förbjud${LETTER}*|brandrisk${LETTER}*|bränder)(?!${LETTER})`,
  'iu',
);
// "behövs inte", "är inte nödvändig", "ska aldrig": a negation within four words after the mention.
const NEGATION_AFTER = new RegExp(`^(?:${LETTER}+\\s+){0,3}(?:inte|ej|aldrig)(?!${LETTER})`, 'iu');

/**
 * True when the words around a mention advise against it, so an ad for that
 * product would contradict the text. "En vattenautomat som inte fryser"
 * describes the product and is not discouraging.
 */
export function isDiscouragedMention(before: string, after: string): boolean {
  const clauseBefore = before.split(/[.!?;:,–—]/).pop() ?? '';
  const clauseAfter = (after.split(/[.!?;:]/)[0] ?? '').trim();
  if (NEGATION_BEFORE.test(clauseBefore) || DISCOURAGING.test(clauseBefore)) return true;
  if (/^som(?![\p{L}\p{N}])/iu.test(clauseAfter)) return false;
  return NEGATION_AFTER.test(clauseAfter) || DISCOURAGING.test(clauseAfter);
}
