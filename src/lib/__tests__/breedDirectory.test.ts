import { describe, expect, it } from 'vitest';
import { renderBreedGuide } from '../../../scripts/render-breed-guides';
import { longformPages } from '@/data/honsraserContent';

const hub = longformPages['honsraser-lista'];
const documentFor = (slug: string) => new DOMParser().parseFromString(renderBreedGuide(longformPages[slug]), 'text/html');

describe('A–Ö-registret i den första HTML-responsen', () => {
  it('ligger före övriga avsnitt och täcker alla befintliga rasguider exakt en gång', () => {
    const doc = documentFor(hub.slug);
    expect(doc.querySelector('article > section h2')?.id).toBe('rasguider-a-o');
    const section = doc.getElementById('rasguider-a-o')!.closest('section')!;
    const links = [...section.querySelectorAll<HTMLAnchorElement>('a[href^="/honsraser/"]')];
    const expected = Object.values(longformPages).filter(p => p.path.startsWith('/honsraser/')).map(p => p.path).sort();
    expect(links.map(a => a.getAttribute('href')).sort()).toEqual(expected);
    expect(new Set(links.map(a => a.getAttribute('href'))).size).toBe(expected.length);
    const names = links.map(a => a.textContent!);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'sv-SE')));
    expect(names[0]).toBe('Araucana');
    expect(names.at(-1)).toBe('Öländsk dvärghöna');
  });

  it('har fungerande bokstavslänkar, innehållsankare och direktlänkar till rasguider från tabellen', () => {
    const doc = documentFor(hub.slug);
    const alphabet = doc.querySelector('nav[aria-label="Hoppa till bokstav"]')!;
    const letters = [...alphabet.querySelectorAll('a')].map(a => a.textContent);
    expect(letters[0]).toBe('A');
    expect(letters.at(-1)).toBe('Ö');
    for (const a of doc.querySelectorAll('article a[href^="#"]')) {
      expect(doc.getElementById(a.getAttribute('href')!.slice(1)), a.outerHTML).not.toBeNull();
    }
    const ids = [...doc.querySelectorAll('[id]')].map(el => el.id);
    expect(ids.length).toBe(new Set(ids).size);
    const table = doc.querySelector('table')!;
    for (const row of hub.breedTable!) {
      const rowHeader = [...table.querySelectorAll('th[scope="row"]')].find(el => el.textContent === row.namn)!;
      expect(rowHeader.querySelector('a')?.getAttribute('href')).toBe(row.href);
      if (row.href) expect(Object.values(longformPages).some(page => page.path === row.href)).toBe(true);
    }
    expect(table.querySelector('a[href="/honsraser/wyandotte"]')).not.toBeNull();
    expect(table.querySelector('a[href="/honsraser/olandsk-hona"]')).not.toBeNull();
  });

  it('ger den befintliga listan, inte en ny URL, tydligare sökmetadata', () => {
    expect(hub.path).toBe('/honsraser-lista');
    expect(hub.title).toMatch(/^Hönsraser A–Ö – lista/);
    expect(hub.description).toMatch(/alfabetiska lista A–Ö/);
    expect(longformPages.wyandotte.title).toContain('Wyandotte höns');
    expect(longformPages.brahma.title).toContain('Brahma höns');
    expect(longformPages['skansk-blommehona'].description).toContain('blommehöns');
    for (const slug of [hub.slug, 'wyandotte', 'barnevelder', 'brahma', 'skansk-blommehona', 'dvarghons']) {
      const page = longformPages[slug];
      expect(page.title.length).toBeLessThanOrEqual(65);
      expect(page.description.length).toBeLessThanOrEqual(160);
      expect(documentFor(slug).querySelectorAll('h1')).toHaveLength(1);
    }
  });

  it('länkar från dvärgguiden till rätt ras och tillbaka till översikten', () => {
    const doc = documentFor('dvarghons');
    expect(doc.querySelector('article a[href="/honsraser/olandsk-hona"]')?.textContent).toBe('Öländsk dvärghöna');
    expect(doc.querySelector('article a[href="/honsraser/sebright"]')).not.toBeNull();
    expect(doc.querySelector('nav[aria-label="Läs vidare"] a[href="/honsraser-lista"]')).not.toBeNull();
  });
});
