import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import LandingNavbar from '@/components/LandingNavbar';
import LandingFooter from '@/components/LandingFooter';
import { BLOG_CATEGORY_META, blogCategoryLabel, type BlogCategoryMeta } from '@/data/blogCategories.mjs';
import type { PublicBlogPost } from '@/hooks/usePublicBlogPosts';
import { formatSwedishDate } from '@/lib/prerenderBlogHub.mjs';
import './blog-archive.css';

interface ArchiveProps {
  heading: string;
  intro?: string;
  currentTopic?: string;
  posts: PublicBlogPost[];
  children: ReactNode;
}

export function BlogArchive({ heading, intro, currentTopic, posts, children }: ArchiveProps) {
  const itemList = posts.map((post, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    url: `https://honsgarden.se/blogg/${post.slug}`,
    name: post.title,
  }));
  return (
    <div className="blog-archive">
      {itemList.length > 0 && (
        <script type="application/ld+json">
          {JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: itemList }).replace(/</g, '\\u003c')}
        </script>
      )}
      <LandingNavbar />
      <main id="main-content" tabIndex={-1} className="archive-main mx-auto">
        <nav aria-label="Brödsmulor" className="archive-breadcrumb">
          <Link to="/">Hem</Link><span aria-hidden="true">/</span>
          {currentTopic
            ? <><Link to="/blogg">Blogg</Link><span aria-hidden="true">/</span><span aria-current="page">{currentTopic}</span></>
            : <span aria-current="page">Blogg</span>}
        </nav>
        <header className="archive-heading">
          <h1>{heading}</h1>
          {intro && <p>{intro}</p>}
        </header>
        {children}
        <aside className="archive-account flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p>Samla ägg, foder och anteckningar om din egen flock.</p>
          <div className="flex flex-wrap gap-x-4">
            <Link className="inline-flex items-center font-semibold" to="/verktyg">Gratis verktyg för flocken</Link>
            <Link className="inline-flex items-center font-semibold" to="/login?mode=register">Skapa gratis konto</Link>
          </div>
        </aside>
      </main>
      <LandingFooter />
    </div>
  );
}

export function BlogTopics({ categories, current }: { categories: [string, BlogCategoryMeta][]; current?: string }) {
  const navigate = useNavigate();
  if (!categories.length) return null;
  return (
    <div className="archive-navigation">
      <div className="archive-topic-select">
        <label htmlFor="blog-topic">Ämne</label>
        <select className="min-w-0 max-w-full flex-1 min-h-11 py-2 pl-3 pr-8" id="blog-topic" value={current ?? ''} onChange={event => navigate(event.target.value ? `/blogg/kategori/${event.target.value}` : '/blogg')}>
          <option value="">Alla artiklar</option>
          {categories.map(([slug, { label }]) => <option key={slug} value={slug}>{label}</option>)}
        </select>
      </div>
      <nav aria-label="Kategorier" className="archive-topics">
        <Link to="/blogg" aria-current={!current ? 'page' : undefined}>Alla artiklar</Link>
        {categories.map(([slug, { label }]) => (
          <Link key={slug} to={`/blogg/kategori/${slug}`} aria-current={slug === current ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
    </div>
  );
}

interface ArticleResultsProps {
  posts: PublicBlogPost[];
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  empty: string;
  featured?: boolean;
}

export function ArticleResults({ posts, isLoading, isError, retry, empty, featured = false }: ArticleResultsProps) {
  const [params, setParams] = useSearchParams();
  const expanded = params.get('view') === 'all';
  function setExpanded(open: boolean) {
    if (open === expanded) return;
    const next = new URLSearchParams(params);
    if (open) next.set('view', 'all');
    else next.delete('view');
    setParams(next, { replace: true, preventScrollReset: true });
  }
  if (isLoading) return <p role="status" className="archive-status">Hämtar artiklar …</p>;
  if (!posts.length && isError) return (
    <div role="status" className="archive-status">
      <p>Artiklarna kunde inte hämtas.</p>
      <button type="button" onClick={retry}>Försök igen</button>
    </div>
  );
  if (!posts.length) return <p role="status" className="archive-status">{empty}</p>;
  function rows(items: PublicBlogPost[], from: number) {
    return (
      <ul className="m-0 list-none p-0">
        {items.map((post, index) => {
          const isLead = featured && from + index === 0;
          const image = post.feature_image_url || post.cover_image_url || (isLead && BLOG_CATEGORY_META[post.category ?? '']?.ogImage);
          return (
            <li key={post.id || post.slug}>
              <Link to={`/blogg/${post.slug}`} className={isLead ? 'archive-post archive-lead' : 'archive-post'}>
                {image && <img src={image} alt="" width="480" height="340" loading={from + index < 2 ? 'eager' : 'lazy'} />}
                <div className="archive-post-body min-w-0">
                  <div className="archive-post-meta">
                    {post.category && <span>{blogCategoryLabel(post.category) ?? post.category}</span>}
                    {post.published_at && <time dateTime={post.published_at}>{formatSwedishDate(post.published_at)}</time>}
                    {!!post.reading_time_minutes && <span>{post.reading_time_minutes} min</span>}
                  </div>
                  <h2>{post.title}</h2>
                  {post.excerpt && <p>{post.excerpt}</p>}
                  {isLead && <span className="archive-read inline-block">Läs artikeln <span aria-hidden="true">→</span></span>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }
  const visible = 9;
  return (
    <>
      {rows(posts.slice(0, visible), 0)}
      {posts.length > visible && (
        <details className="archive-more" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
          <summary>Fler artiklar ({posts.length - visible})</summary>
          {rows(posts.slice(visible), visible)}
        </details>
      )}
    </>
  );
}
