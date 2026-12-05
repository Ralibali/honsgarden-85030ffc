import { useSeo } from '@/hooks/useSeo';
import { usePublicBlogPosts } from '@/hooks/usePublicBlogPosts';
import { BLOG_CATEGORY_META, blogCategoryLabel } from '@/data/blogCategories.mjs';
import { Navigate, useSearchParams } from 'react-router-dom';
import { legacyBlogTarget } from '@/lib/legacyBlog';
import { Search } from 'lucide-react';
import { ArticleResults, BlogArchive, BlogTopics } from '@/components/blog/BlogArchive';
import { BLOG_INDEX_H1, BLOG_INDEX_INTRO } from '@/lib/prerenderBlogHub.mjs';
import DigitalProductShelf from '@/components/blog/DigitalProductShelf';

function searchableText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('sv-SE');
}

export default function Guides() {
  const [params, setParams] = useSearchParams();
  const legacyTarget = legacyBlogTarget(params.toString());
  const query = params.get('q') ?? '';
  function setQuery(value: string) {
    const next = new URLSearchParams(params);
    next.delete('view');
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true, preventScrollReset: true });
  }
  useSeo({
    title: 'Blogg om höns – Guider, köpguider & tips | Hönsgården',
    description: 'Guider och praktiska tips om höns, hönshus, foder och vardagen med en hobbyflock. Läs, planera och samla din egen erfarenhet i Hönsgården.',
    path: '/blogg',
    ogImage: '/blog-images/hens-garden.jpg',
    ogImageAlt: 'Höns i en vacker trädgård – Hönsgårdens blogg',
    jsonLd: [
      {
        '@type': 'CollectionPage',
        '@id': 'https://honsgarden.se/blogg',
        name: 'Bloggen – Guider, köpguider & tips om höns',
        description: 'Guider, köpguider och tips om höns, hönshus, foder och hälsa.',
        url: 'https://honsgarden.se/blogg',
        isPartOf: { '@id': 'https://honsgarden.se/#website' },
        inLanguage: 'sv-SE',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hem', item: 'https://honsgarden.se' },
          { '@type': 'ListItem', position: 2, name: 'Blogg', item: 'https://honsgarden.se/blogg' },
        ],
      },
    ],
  });

  const { data: posts = [], isLoading, isError, refetch } = usePublicBlogPosts();
  // Only categories that have articles; an empty category page is noindexed.
  const categories = Object.entries(BLOG_CATEGORY_META).filter(([key]) => posts.some((post) => post.category === key));

  const words = searchableText(query).trim().split(/\s+/).filter(Boolean);
  const matches = words.length ? posts.filter(post => {
    const text = searchableText([post.title, post.excerpt, blogCategoryLabel(post.category), ...(post.tags ?? [])].join(' '));
    return words.every(word => text.includes(word));
  }) : posts;

  if (legacyTarget) return <Navigate replace to={legacyTarget} />;

  return (
    <BlogArchive heading={BLOG_INDEX_H1} intro={BLOG_INDEX_INTRO} posts={posts}>
      <div role="search" aria-label="Sök i bloggen" className="archive-search">
        <Search size={19} aria-hidden="true" />
        <input type="search" aria-label="Sök bland artiklarna" placeholder="Sök bland artiklarna" value={query} onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" aria-label="Rensa sökning" onClick={() => setQuery('')}>Rensa</button>}
      </div>
      <BlogTopics categories={categories} />
      <section aria-label={words.length ? 'Sökresultat' : 'Senaste artiklarna'}>
        {words.length > 0 && matches.length > 0 && <p role="status" className="archive-count">{matches.length} {matches.length === 1 ? 'träff' : 'träffar'}</p>}
        <ArticleResults key={query} featured={!words.length} posts={matches} isLoading={isLoading} isError={isError && posts.length === 0} retry={() => refetch()}
          empty={words.length ? 'Inga artiklar matchar din sökning. Prova ett annat ord.' : 'Inga artiklar publicerade ännu.'} />
      </section>
      {!words.length && <div className="archive-shop"><DigitalProductShelf /></div>}
    </BlogArchive>
  );
}
