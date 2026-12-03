// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
// The newsletter form imports the client; rendering never calls it.
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { forSwedishSite, PUBLIC_TOOL_PAGES, renderLandingNavigation, renderPublicTools } from '../../../scripts/render-public-pages';
import { extractH1Texts } from '@/lib/prerenderTopicPages';

// Same environment as the build: no window, so the markup is what crawlers get before JavaScript.
describe('prerendered tool pages and landing menu', () => {
  it('renders each tool page with its own H1, its content and the site menu', () => {
    const pages = renderPublicTools();
    expect(Object.keys(pages)).toEqual(Object.keys(PUBLIC_TOOL_PAGES));
    expect(Object.fromEntries(Object.entries(pages).map(([path, html]) => [path, extractH1Texts(html)]))).toEqual({
      '/verktyg/aggkalkylator': ['Äggkalkylator'],
      '/verktyg/vad-kostar-hons': ['Vad kostar det att skaffa höns?'],
      '/verktyg/aggregler-vagvisare': ['Äggregler-vägvisaren'],
      '/verktyg/klackningskalkylator': ['Kläckningskalkylator'],
    });
    for (const html of Object.values(pages)) {
      expect(html).toMatch(/<main\b/);
      expect(html).toContain('aria-label="Huvudnavigation"');
      expect(html).not.toMatch(/opacity:0|Honsgarden/);
      expect(html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length).toBeGreaterThan(120);
    }
  });

  it('renders the landing menu and the footer with Swedish labels', () => {
    const { navbar, footer } = renderLandingNavigation();
    for (const href of ['/blogg', '/priser', '/marknad', '/verktyg/aggkalkylator']) expect(navbar).toContain(`href="${href}"`);
    expect(navbar).not.toContain('opacity:0');
    expect(footer).toMatch(/href="\/integritet"[^>]*>Integritetspolicy<\/a>/);
    expect(footer).toMatch(/href="\/agglogg"[^>]*>Digital ägglogg<\/a>/);
    expect(footer).not.toMatch(/links\.|columns\.|Honsgarden/);
  });

  it('shows animated elements and uses the Swedish name before JavaScript runs', () => {
    expect(forSwedishSite('<nav style="opacity:0;transform:translateY(-20px)">Honsgarden på honsgarden.se</nav>'))
      .toBe('<nav>Hönsgården på honsgarden.se</nav>');
  });
});
