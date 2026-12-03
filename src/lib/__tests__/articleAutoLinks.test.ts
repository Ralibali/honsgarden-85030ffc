import { describe, expect, it } from 'vitest';
import { foldDiacritics, internalLinkPhrases, isAdvertisingLink, linkedBlogSlugs, linkGlossaryMentions, linkInternalMentions } from '@/lib/articleAutoLinks';
import { isDiscouragedMention } from '@/lib/articleText';

const posts = [
  { slug: 'kopa-hons', title: 'Köpa höns – guide till var du hittar friska höns och vad de kostar' },
  { slug: 'hons-varper-inte', title: 'Varför värper mina höns inte? 12 vanliga orsaker och vad du gör' },
  { slug: 'bast-honsras-sverige', title: 'Bästa hönsrasen för nybörjare i Sverige – 12 raser jämförda' },
  { slug: 'klacka-agg', title: 'Kläcka ägg – guide till att kläcka kycklingägg hemma' },
  { slug: 'kvalster-hons', title: 'Kvalster hos höns – så upptäcker och behandlar du röd hönskvalster' },
];
const links = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);

describe('internal links', () => {
  it('never links generic single words from other titles', () => {
    const html = '<p>Friska hönor värper. Fler orsaker och raser finns i boken.</p>';
    expect(linkInternalMentions(html, posts)).toBe(html);
  });

  it('links a whole title phrase to its article', () => {
    const out = linkInternalMentions('<p>Vill du kläcka ägg i vår behöver du en plan.</p>', posts);
    expect(links(out)).toEqual([['/blogg/klacka-agg', 'kläcka ägg']]);
    expect(out.replace(/<[^>]+>/g, '')).toBe('Vill du kläcka ägg i vår behöver du en plan.');
  });

  it('matches a slug phrase regardless of å, ä and ö', () => {
    const out = linkInternalMentions('<p>Läs mer om höns på vintern innan det blir kallt.</p>', [{ slug: 'hons-pa-vintern', title: 'Vinterguide – kyla och ljus' }]);
    expect(links(out)).toEqual([['/blogg/hons-pa-vintern', 'höns på vintern']]);
    expect(foldDiacritics('Kläcka ägg på Öland')).toBe('Klacka agg pa Oland');
  });

  it('does not link inside words', () => {
    const html = '<p>De kläckta äggen och kläcka äggen i morgon.</p>';
    expect(linkInternalMentions(html, posts)).toBe(html);
  });

  it('adds no second link to an article the text already links to', () => {
    const html = '<p>Läs <a href="https://honsgarden.se/blogg/klacka-agg">guiden</a>. Att kläcka ägg tar tre veckor.</p>';
    expect(linkInternalMentions(html, posts)).toBe(html);
    expect([...linkedBlogSlugs(html)]).toEqual(['klacka-agg']);
  });

  it('never links inside existing links, headings or the article itself', () => {
    const html = '<h2>Kläcka ägg</h2><p><a href="/x">kläcka ägg</a></p>';
    expect(linkInternalMentions(html, posts)).toBe(html);
    expect(linkInternalMentions('<p>Kläcka ägg är roligt.</p>', posts, { currentSlug: 'klacka-agg' })).toBe('<p>Kläcka ägg är roligt.</p>');
  });

  it('respects the limit', () => {
    const html = '<p>Kläcka ägg.</p><p>Kvalster hos höns.</p>';
    expect(links(linkInternalMentions(html, posts, { max: 1 }))).toHaveLength(1);
    expect(links(linkInternalMentions(html, posts))).toHaveLength(2);
  });

  it('uses title and slug phrases of at least two words, never single words', () => {
    const phrases = internalLinkPhrases([
      { slug: 'hons', title: 'Höns – allt om höns' },
      { slug: 'honsgard', title: 'Hönsgård – planera rastgården' },
      { slug: 'kvalster-hons', title: 'Kvalster hos höns' },
    ]);
    expect(phrases.map((p) => p.phrase)).toEqual(['Kvalster hos höns', 'kvalster hons']);
    const html = '<p>En hönsgård behöver skugga.</p><table><tr><th>Kvalster hos höns</th></tr></table>';
    expect(linkInternalMentions(html, [{ slug: 'honsgard', title: 'Hönsgård – planera rastgården' }, { slug: 'kvalster-hons', title: 'Kvalster hos höns' }])).toBe(html);
  });
});

describe('glossary links', () => {
  const lampa = { keyword: 'värmelampa', url: 'https://do.p-lindberg.se/t/t?a=1', rel: 'sponsored noopener' };
  const guide = { keyword: 'ruggning', url: '/blogg/ruggning', rel: 'noopener' };

  it('skips a sponsored keyword in a sentence that advises against it and links a later neutral mention', () => {
    const html = '<p>Vuxna höns klarar sig utan värmelampa.</p><p>Kycklingar behöver värme, till exempel en värmelampa med skyddsgaller.</p>';
    const out = linkGlossaryMentions(html, [lampa]);
    expect(links(out)).toEqual([[lampa.url.replace(/&/g, '&amp;'), 'värmelampa']]);
    expect(out.indexOf('<a ')).toBeGreaterThan(out.indexOf('Kycklingar'));
  });

  it('links an editorial keyword even in a negative sentence', () => {
    const out = linkGlossaryMentions('<p>Det är inte ruggning om fläckarna är kala.</p>', [guide]);
    expect(links(out)).toEqual([['/blogg/ruggning', 'ruggning']]);
  });

  it('treats shop and affiliate network urls as ads even without rel="sponsored"', () => {
    const shop = { keyword: 'värmelampa', url: 'https://www.p-lindberg.se/varmelampa?a=1&b=2', rel: 'noopener' };
    const html = '<p>Du behöver ingen värmelampa till vuxna höns.</p>';
    expect(linkGlossaryMentions(html, [shop])).toBe(html);
    expect(isAdvertisingLink(shop)).toBe(true);
    expect(isAdvertisingLink({ url: 'https://www.awin1.com/cread.php?awinmid=1', rel: 'noopener' })).toBe(true);
    expect(isAdvertisingLink({ url: 'https://jordbruksverket.se/djur', rel: 'noopener' })).toBe(false);
    const out = linkGlossaryMentions('<p>Välj en värmelampa med skyddsgaller.</p>', [shop]);
    expect(out).toContain('href="https://www.p-lindberg.se/varmelampa?a=1&amp;b=2"');
  });

  it('links each keyword once and never inside headings or links', () => {
    const html = '<h2>Ruggning</h2><p><a href="/y">ruggning</a> och ruggning och ruggning.</p>';
    expect(links(linkGlossaryMentions(html, [guide]))).toEqual([['/y', 'ruggning'], ['/blogg/ruggning', 'ruggning']]);
  });
});

describe('discouraging context', () => {
  it.each([
    ['Välj varmt ljus och inte en ', '.'],
    ['Du behöver ingen ', ' för vuxna höns.'],
    ['Hönsen klarar sig utan ', '.'],
    ['Använd en värmeplatta i stället för en ', '.'],
    ['En ', ' behövs inte för vuxna höns.'],
    ['', ' är farlig i ett dammigt hönshus.'],
    ['Vi avråder från att köpa en ', '.'],
    ['Undvik ', ' i hönshuset.'],
  ])('treats "%s…%s" as advice against the product', (before, after) => {
    expect(isDiscouragedMention(before, after)).toBe(true);
  });

  it.each([
    ['En ', ' som inte fryser är guld värd på vintern.'],
    ['Om hönsen inte värper kan en ', ' visa om äggen är befruktade.'],
    ['Hönsen behöver inte värme, men en ', ' hjälper kycklingarna.'],
    ['Välj en ', ' med lock.'],
  ])('treats "%s…%s" as a neutral mention', (before, after) => {
    expect(isDiscouragedMention(before, after)).toBe(false);
  });
});
