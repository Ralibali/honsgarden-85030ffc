import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { PRELOAD_LIMIT_MS, preloadPrerenderedPage } from '@/lib/prerenderedPages';
import { preloadedPublicBlogPost } from '@/lib/publicBlogPost';

const maybeSingle = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => {
  const query: Record<string, unknown> = {};
  for (const step of ['select', 'eq', 'order', 'in']) query[step] = () => query;
  query.maybeSingle = maybeSingle;
  query.single = async () => ({ data: { display_name: 'Agda' }, error: null });
  return { supabase: { from: () => query } };
});

function canonical(path: string) {
  document.head.innerHTML = `<link rel="canonical" href="https://honsgarden.se${path}">`;
}

describe('sidor med färdig HTML', () => {
  beforeEach(() => { maybeSingle.mockResolvedValue({ data: { slug: 'foder', author_id: 'a', category: 'foder' }, error: null }); });
  afterEach(() => { document.head.innerHTML = ''; vi.useRealTimers(); });

  it('ritar en förhämtad sida direkt, utan laddningsrutan emellan', async () => {
    const Page = lazyWithRetry(async () => ({ default: () => <p>Orpington</p> }));
    await Page.preload();
    render(<Suspense fallback={<p>Laddar...</p>}><Page /></Suspense>);
    expect(screen.getByText('Orpington')).toBeInTheDocument();
    expect(screen.queryByText('Laddar...')).not.toBeInTheDocument();
  });

  it('visar laddningsrutan som förut när sidan inte är hämtad', async () => {
    const Page = lazyWithRetry(async () => ({ default: () => <p>Orpington</p> }));
    render(<Suspense fallback={<p>Laddar...</p>}><Page /></Suspense>);
    expect(screen.getByText('Laddar...')).toBeInTheDocument();
    expect(await screen.findByText('Orpington')).toBeInTheDocument();
  });

  it('hämtar artikelns innehåll innan React startar', async () => {
    canonical('/blogg/foder');
    await preloadPrerenderedPage('/blogg/foder/');
    expect(preloadedPublicBlogPost('foder')?.post).toMatchObject({ slug: 'foder', author_name: 'Agda' });
    expect(preloadedPublicBlogPost('annan')).toBeUndefined();
  });

  it('väntar inte när HTML-sidan hör till en annan adress', () => {
    canonical('/');
    expect(preloadPrerenderedPage('/blogg/ny-artikel')).toBeUndefined();
    expect(preloadPrerenderedPage('/')).toBeUndefined();
    expect(preloadPrerenderedPage('/login')).toBeUndefined();
    document.head.innerHTML = '';
    expect(preloadPrerenderedPage('/honsraser/orpington')).toBeUndefined();
    expect(preloadPrerenderedPage('/blogg/%')).toBeUndefined();
  });

  it('släpper fram appen om innehållet dröjer', async () => {
    vi.useFakeTimers();
    maybeSingle.mockReturnValue(new Promise(() => {}));
    canonical('/blogg/foder');
    const done = vi.fn();
    void preloadPrerenderedPage('/blogg/foder')!.then(done);
    await vi.advanceTimersByTimeAsync(PRELOAD_LIMIT_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
  });
});
