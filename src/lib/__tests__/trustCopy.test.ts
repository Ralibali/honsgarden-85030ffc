import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SaljaAgg from '@/pages/SaljaAgg';

vi.mock('@/hooks/useSeo', () => ({ useSeo: () => undefined }));
vi.mock('@/components/LandingNavbar', () => ({ default: () => null }));
vi.mock('@/components/LandingFooter', () => ({ default: () => null }));
vi.mock('@/components/StickyMobileCTA', () => ({ default: () => null }));
vi.mock('@/components/landing/AiPitchGenerator', () => ({ default: () => null }));
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

const TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date());

describe('trust copy – rendered SaljaAgg', () => {
  let page: HTMLElement;
  beforeEach(() => {
    page = render(createElement(MemoryRouter, null, createElement(SaljaAgg))).container;
  });
  afterEach(cleanup);
  const text = () => (page.textContent || '').replace(/\s+/g, ' ');
  const rules = () => {
    const heading = [...page.querySelectorAll('h3')].find(node => node.textContent === 'Vilka regler gäller när jag säljer ägg?');
    expect(heading, 'Rules must be available in the visible FAQ').toBeTruthy();
    return heading!.parentElement!;
  };

  it('never substitutes an authority notification for approved egg packing', () => {
    expect(text()).not.toMatch(/anmäl[an]* till Livsmedelsverket/i);
  });

  it('explains approved egg packing for retail sales and links its competent authority', () => {
    expect(rules().textContent).toMatch(/hönsägg till butik eller restaurang.*godkänt äggpackeri/i);
    expect([...rules().querySelectorAll('a')].map(link => link.href)).toContain(
      'https://www.livsmedelsverket.se/foretagande-regler-kontroll/regler-for-livsmedelsforetag/primarproduktion/forsaljning-av-honsagg/',
    );
  });

  it('directs the food-business registration decision to länsstyrelsen', () => {
    expect(rules().textContent).toMatch(/kontrollera.*livsmedelsverksamheten.*registreras hos länsstyrelsen/i);
    expect(rules().textContent).not.toMatch(/livsmedelsverksamheten.*registreras hos Livsmedelsverket/i);
  });

  it('states that even a small holding must be registered with Jordbruksverket', () => {
    expect(rules().textContent).toMatch(/platsen där du håller hönsen ska registreras hos Jordbruksverket, även om du bara har några höns/i);
  });

  it('taxes hobby surplus without inventing a fixed tax-free threshold', () => {
    expect(text()).not.toMatch(/skattefritt upp till|50\s?000\s?(?:kr|kronor)/i);
    expect(text()).toMatch(/överskott från hobbyverksamhet ska deklareras/i);
    expect(text()).toMatch(/hobby och näringsverksamhet skiljs inte åt av en fast inkomstgräns/i);
  });

  it('renders actual links to the primary sources, including centralised URLs', () => {
    const hrefs = [...page.querySelectorAll('a')].map(link => link.href);
    for (const href of [
      'https://www.livsmedelsverket.se/foretagande-regler-kontroll/regler-for-livsmedelsforetag/primarproduktion/forsaljning-av-honsagg/',
      'https://jordbruksverket.se/djur/lantbruksdjur-och-hastar/fjaderfan/registrering-och-godkannande',
      'https://www.skatteverket.se/privat/skatter/arbeteochinkomst/inkomster/hobby',
    ]) expect(hrefs).toContain(href);
  });
});

describe('trust copy – legal entity & dates', () => {
  const terms = read('src/pages/Terms.tsx');
  const about = read('src/pages/About.tsx');

  it('names the operating legal entity in Swedish terms', () => {
    expect(terms).toMatch(/aurora media AB \(org\.nr 559272-0220\)/i);
    expect(terms).toContain('info@auroramedia.se');
  });

  it('names the operating legal entity in English terms', () => {
    expect(terms).toMatch(/aurora media AB \(reg\. no\. 559272-0220\)/i);
  });

  it('shows the operator on the About page footer', () => {
    expect(about).toContain('Aurora Media AB (org.nr 559272-0220), Linköping');
  });

  it('has no legal page dated in the future', () => {
    const dates = [...terms.matchAll(/(?:Senast uppdaterad|Last updated): (\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]);
    expect(dates.length).toBeGreaterThan(0);
    for (const date of dates) {
      expect(date <= TODAY, `legal date ${date} must not be in the future`).toBe(true);
    }
  });
});
