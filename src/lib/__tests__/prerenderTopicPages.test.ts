import { describe, expect, it } from 'vitest';
import { longformPages } from '@/data/honsraserContent';
import { renderBreedGuide } from '../../../scripts/render-breed-guides';
import {
  CTR_DOCUMENT_TITLES as BUILD_CTR_DOCUMENT_TITLES,
  assertHomePageHtml as assertBuildHomePageHtml,
  HOME_TOPIC_H1 as BUILD_HOME_TOPIC_H1,
  injectTopicBody as injectBuildTopicBody,
  renderHomeTopicBody as renderBuildHomeTopicBody,
} from '@/lib/prerenderTopicPages.mjs';
import {
  CTR_DOCUMENT_TITLES,
  DEMO_DOCUMENT_TITLE,
  DEMO_PATH,
  DEMO_TOPIC_H1,
  HOME_DOCUMENT_TITLE,
  HOME_PATH,
  HOME_TOPIC_H1,
  TOPIC_PAGE_PATHS,
  assertDemoPageHtml,
  assertHomePageHtml,
  assertTopicPageHtml,
  documentTitleForPath,
  extractH1Texts,
  extractRootInnerHtml,
  injectTopicBody,
  renderDemoTopicBody,
  renderHomeTopicBody,
  stripGenericBrandH1,
} from '@/lib/prerenderTopicPages';

const SPA_SHELL = `<!doctype html>
<html lang="sv">
  <head>
    <title>Hönsgården – Äggloggare & App för Hobbyuppfödare av Höns</title>
  </head>
  <body>
    <div id="root"></div>
    <noscript>
      <div>
        <h1>Hönsgården</h1>
        <p>JavaScript behöver vara aktiverat för att använda Hönsgården.</p>
      </div>
    </noscript>
  </body>
</html>`;

function withTitle(html: string, title: string) {
  return html.replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`);
}

function prerenderBreed(slug: string) {
  const page = longformPages[slug];
  const { path, h1, title } = page;
  return {
    path,
    h1,
    title,
    html: injectTopicBody(withTitle(SPA_SHELL, title), renderBreedGuide(page)),
  };
}

function prerenderFoderkostnadArticle() {
  const path = '/blogg/berakna-foderkostnad-for-hons';
  const articleH1 = 'Beräkna foderkostnad för höns enkelt';
  const title = documentTitleForPath(path, `${articleH1} | Hönsgården`);
  const body = `<main id="main-content"><article><h1>${articleH1}</h1><p>Räkna på säcken, inte på känsla.</p></article></main>`;
  return {
    path,
    h1: articleH1,
    title,
    html: injectTopicBody(withTitle(SPA_SHELL, title), body),
  };
}

describe('prerender topic H1 + CTR titles', () => {
  it('SPA-skalet har generic Hönsgården-H1 innan prerender', () => {
    expect(extractH1Texts(SPA_SHELL)).toEqual(['Hönsgården']);
    expect(() => assertTopicPageHtml(SPA_SHELL, {
      path: '/honsraser/orpington',
      topicH1: 'Orpington',
      titleIncludes: ['Orpington'],
    })).toThrow(/generic H1/);
  });

  it('tar bort leftover noscript-H1 när topic-body injiceras', () => {
    const html = injectTopicBody(SPA_SHELL, '<main><h1>Orpington – värpning, temperament och skötsel</h1></main>');
    expect(extractH1Texts(html)).toEqual(['Orpington – värpning, temperament och skötsel']);
    expect(stripGenericBrandH1('<h1>Hönsgården</h1>')).toBe('');
  });

  it('keeps literal replacement tokens unchanged in the mirrored build and TypeScript helpers', () => {
    const body = '<main><h1>Gården</h1><p>$& $` $\' $$</p></main>';
    const html = injectTopicBody(SPA_SHELL, body);
    expect(html).toBe(injectBuildTopicBody(SPA_SHELL, body));
    expect(html).toContain(`<div id="root">${body}</div>`);
    expect(html.match(/<div id="root">/g)).toHaveLength(1);
  });

  it.each([
    ['orpington', 'Orpington', ['Orpington-höna', '~180']],
    ['sussex', 'Sussex', ['Sussex höns', '~200']],
    ['araucana', 'Araucana', ['blå ägg', '~200']],
    ['hedemorahona', 'Hedemorahöna', ['Hedemorahöna', 'Dalarna']],
  ] as const)('%s får topic-H1 och CTR-title, inte generic Hönsgården', (slug, topic, titleIncludes) => {
    const page = prerenderBreed(slug);
    expect(page.html).not.toContain('<h1>Hönsgården</h1>');
    const result = assertTopicPageHtml(page.html, {
      path: page.path,
      topicH1: topic,
      titleIncludes: [...titleIncludes],
    });
    expect(result.title).toBe(CTR_DOCUMENT_TITLES[page.path]);
    expect(result.title).not.toMatch(/^Hönsgården/);
    expect(page.html).toContain(`<h1 class="font-serif`);
  });

  it('rassidornas prerender länkar crawlbart till vårens köp- och kläckningssidor', () => {
    const page = prerenderBreed('orpington');
    for (const href of ['/blogg/kopa-hons', '/verktyg/vad-kostar-hons', '/blogg/klacka-agg', '/klackningskalender']) {
      expect(page.html).toContain(`href="${href}"`);
    }
  });

  it('foderkostnad-artikeln behåller artikelns H1 och får CTR-title', () => {
    const page = prerenderFoderkostnadArticle();
    expect(page.html).not.toContain('<h1>Hönsgården</h1>');
    const result = assertTopicPageHtml(page.html, {
      path: page.path,
      topicH1: 'Beräkna foderkostnad för höns enkelt',
      titleIncludes: ['foderkostnad', 'kalkyl'],
    });
    expect(result.title).toBe(CTR_DOCUMENT_TITLES[page.path]);
    expect(result.h1s).not.toContain('Hönsgården');
  });

  it('SPA-skalet för / har tomt #root och bara generic Hönsgården-H1', () => {
    expect(extractRootInnerHtml(SPA_SHELL)).toBe('');
    expect(() => assertHomePageHtml(SPA_SHELL)).toThrow(/tomt #root/);
  });

  it('prerenderad startsida får marketing-H1 i #root, inte generic Hönsgården', () => {
    const body = renderHomeTopicBody();
    expect(body).toBe(renderBuildHomeTopicBody());
    expect(BUILD_HOME_TOPIC_H1).toBe(HOME_TOPIC_H1);
    const html = injectTopicBody(withTitle(SPA_SHELL, HOME_DOCUMENT_TITLE), body);
    expect(extractRootInnerHtml(html)).toContain(HOME_TOPIC_H1);
    expect(html).not.toContain('<h1>Hönsgården</h1>');
    const result = assertHomePageHtml(html);
    expect(result.title).toBe(HOME_DOCUMENT_TITLE);
    expect(result.h1s).toEqual(['Logga dagens ägg. Följ din flock.']);
    expect(assertBuildHomePageHtml(html)).toEqual(result);
    const duplicated = html.replace('</main>', `<h1>${HOME_TOPIC_H1}</h1></main>`);
    expect(() => assertHomePageHtml(duplicated)).toThrow(/ska ha en topic-H1/);
    expect(() => assertBuildHomePageHtml(duplicated)).toThrow(/ska ha en topic-H1/);
    expect(HOME_PATH).toBe('/');
  });

  it('prerenderad /demo får demo-H1 och canonical, inte landningens hero', () => {
    const html = injectTopicBody(withTitle(SPA_SHELL, DEMO_DOCUMENT_TITLE), renderDemoTopicBody())
      .replace('</head>', '<link rel="canonical" href="https://honsgarden.se/demo">\n<meta name="robots" content="noindex, nofollow">\n</head>');
    expect(extractRootInnerHtml(html)).toContain(DEMO_TOPIC_H1);
    expect(html).not.toContain(HOME_TOPIC_H1);
    expect(html).not.toContain('<h1>Hönsgården</h1>');
    const result = assertDemoPageHtml(html);
    expect(result.title).toBe(DEMO_DOCUMENT_TITLE);
    expect(result.h1s.some((h1) => h1.includes(DEMO_TOPIC_H1))).toBe(true);
    expect(DEMO_PATH).toBe('/demo');
  });

  it('title-overrides gäller bara de listade URL:erna', () => {
    expect(CTR_DOCUMENT_TITLES).toEqual(BUILD_CTR_DOCUMENT_TITLES);
    expect(TOPIC_PAGE_PATHS).toEqual([
      '/honsraser/orpington',
      '/honsraser/sussex',
      '/honsraser/araucana',
      '/honsraser/hedemorahona',
      '/honsraser/barnevelder',
      '/honsraser/brahma',
      '/honsraser/maran',
      '/honsraser/skansk-blommehona',
      '/honsraser/wyandotte',
      '/blogg/foder-till-hons-guide',
      '/blogg/berakna-foderkostnad-for-hons',
    ]);
    expect(documentTitleForPath('/honsraser/welsumer', 'Welsumer – fallback | Hönsgården'))
      .toBe('Welsumer – fallback | Hönsgården');
  });
});
