import { ArticleResults, BlogArchive } from '@/components/blog/BlogArchive';
import { useParams, Link } from 'react-router-dom';
import { useSeo } from '@/hooks/useSeo';
import { withoutConsolidatedPosts } from '@/data/blogConsolidation.mjs';
import { withBlogCategory } from '@/data/blogCategories.mjs';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { RETIRED_TAG } from '@/data/blogConsolidation.mjs';
import NotFound from './NotFound';

export default function BlogTag() {
  const { tag } = useParams<{ tag: string }>();
  const decodedTag = tag || '';
  const displayTag = decodedTag.charAt(0).toUpperCase() + decodedTag.slice(1);

  const { data: posts = [], isLoading, isError, isSuccess, refetch } = useQuery({
    queryKey: ['blog-posts-tag', tag],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('id, title, slug, excerpt, cover_image_url, feature_image_url, category, tags, published_at, reading_time_minutes')
        .eq('is_published', true)
        .contains('tags', [decodedTag])
        .order('published_at', { ascending: false });
      if (error) throw error;
      return withoutConsolidatedPosts(data ?? []).map(withBlogCategory);
    },
    enabled: !!tag,
  });

  useSeo({
    title: `${displayTag} – Artiklar om ${decodedTag} | Hönsgården`,
    description: `Läs alla artiklar om ${decodedTag}. Tips, guider och information från Hönsgården – Sveriges bästa resurs för hönsägare.`,
    path: `/blogg/tagg/${tag}`,
    ogImage: '/blog-images/hens-garden.jpg',
    ogImageAlt: displayTag,
    noindex: 'follow',
  });

  // Fetch all unique tags for navigation
  const { data: allTags = [] } = useQuery({
    queryKey: ['all-blog-tags'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('slug, tags')
        .eq('is_published', true);
      if (error) throw error;
      const tagSet = new Set<string>();
      withoutConsolidatedPosts(data ?? []).forEach(p => p.tags?.forEach((t: string) => tagSet.add(t)));
      return Array.from(tagSet).filter(t => t !== RETIRED_TAG).sort();
    },
  });

  if (decodedTag === RETIRED_TAG) return <NotFound />;
  return (
    <BlogArchive heading={displayTag} currentTopic={displayTag} posts={posts}
      intro={isSuccess ? `${posts.length} ${posts.length === 1 ? 'artikel' : 'artiklar'} taggade med ”${decodedTag}”` : undefined}>
      {allTags.length > 0 && (
        <details className="archive-tags">
          <summary>Bläddra bland taggar</summary>
          <nav aria-label="Taggar" className="archive-topics">
            {allTags.map(t => (
              <Link key={t} to={`/blogg/tagg/${encodeURIComponent(t)}`} aria-current={t === decodedTag ? 'page' : undefined}>{t}</Link>
            ))}
          </nav>
        </details>
      )}
      <ArticleResults posts={posts} isLoading={isLoading} isError={isError} retry={() => refetch()} empty="Inga artiklar med den här taggen ännu." />
    </BlogArchive>
  );
}
