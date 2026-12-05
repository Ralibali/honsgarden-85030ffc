import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Guides from './Guides';
import { usePublicBlogPosts, type PublicBlogPost } from '@/hooks/usePublicBlogPosts';

vi.mock('@/hooks/usePublicBlogPosts', () => ({ usePublicBlogPosts: vi.fn() }));
vi.mock('@/hooks/useSeo', () => ({ useSeo: () => {} }));
vi.mock('@/components/LandingNavbar', () => ({ default: () => null }));
vi.mock('@/components/LandingFooter', () => ({ default: () => null }));
vi.mock('@/components/blog/DigitalProductShelf', () => ({ default: () => null }));

const posts: PublicBlogPost[] = [
  { id: '1', slug: 'bygga-honshus', title: 'Bygga hönshus', excerpt: 'Så får sittpinnarna plats.', category: 'utrustning', tags: ['byggprojekt'], published_at: '2026-08-01', reading_time_minutes: 5, cover_image_url: null, feature_image_url: null },
  { id: '2', slug: 'maran', title: 'Maran', excerpt: 'En höna med mörka ägg.', category: 'raser', tags: [], published_at: '2026-07-01', reading_time_minutes: 3, cover_image_url: null, feature_image_url: null },
];

afterEach(cleanup);

function openArchive(url = '/blogg', data = posts) {
  vi.mocked(usePublicBlogPosts).mockReturnValue({ data, isLoading: false, isSuccess: true } as ReturnType<typeof usePublicBlogPosts>);
  render(<MemoryRouter initialEntries={[url]}><Guides /></MemoryRouter>);
}

describe('bloggarkivet', () => {
  it('opens a shared search and finds posts by tag or category', () => {
    openArchive('/blogg?q=byggprojekt');
    const search = screen.getByRole('searchbox');
    expect(search).toHaveValue('byggprojekt');
    expect(screen.getByRole('link', { name: /Bygga hönshus/ })).toHaveAttribute('href', '/blogg/bygga-honshus');
    expect(screen.queryByRole('link', { name: /Maran/ })).toBeNull();

    fireEvent.change(search, { target: { value: 'HONSHUS' } });
    expect(screen.getByRole('link', { name: /Bygga hönshus/ })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'raser' } });
    expect(screen.getByRole('link', { name: /Maran/ })).toHaveAttribute('href', '/blogg/maran');
    expect(screen.queryByRole('link', { name: /Bygga hönshus/ })).toBeNull();
  });

  it('can clear an empty search and return to category and article links', () => {
    openArchive('/blogg?q=ingen-traff');
    expect(screen.queryByRole('link', { name: /Bygga hönshus/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Rensa sökning/ }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('link', { name: /Bygga hönshus/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hönshus & utrustning' })).toHaveAttribute('href', '/blogg/kategori/utrustning');
  });

  it('offers retry for a failed fetch instead of an empty archive', () => {
    const retry = vi.fn();
    vi.mocked(usePublicBlogPosts).mockReturnValue({ data: [], isLoading: false, isError: true, isSuccess: false, refetch: retry } as unknown as ReturnType<typeof usePublicBlogPosts>);
    render(<MemoryRouter><Guides /></MemoryRouter>);
    expect(screen.getByText('Artiklarna kunde inte hämtas.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByText('Inga artiklar publicerade ännu.')).toBeNull();
  });

  it('keeps older article links in the expandable archive', () => {
    openArchive('/blogg', Array.from({ length: 11 }, (_, i) => ({ ...posts[0], id: String(i), slug: `artikel-${i}`, title: `Artikel ${i}` })));
    expect(document.querySelectorAll('.archive-post')).toHaveLength(11);
    const older = document.querySelector('.archive-more');
    expect(older).not.toHaveAttribute('open');
    expect(older?.querySelectorAll('a')).toHaveLength(2);
  });
});
