import NotFound from './NotFound';
import { ArticleResults, BlogArchive, BlogTopics } from '@/components/blog/BlogArchive';
import { useParams, Navigate } from 'react-router-dom';
import { useSeo } from '@/hooks/useSeo';
import { usePublicBlogPosts } from '@/hooks/usePublicBlogPosts';
import { BLOG_CATEGORY_META, canonicalBlogCategory } from '@/data/blogCategories.mjs';

export default function BlogCategory() {
  const { category } = useParams<{ category: string }>();
  const meta = BLOG_CATEGORY_META[category || ''];
  // "Raser", "hälsa" … are spellings of an existing category.
  const canonical = canonicalBlogCategory(category);

  // The category in the database is free text, so the mapping to a category
  // page happens here (blogCategories.mjs), not in the query.
  const { data: allPosts = [], isLoading, isSuccess, isError, refetch } = usePublicBlogPosts(!!meta);
  const posts = allPosts.filter((post) => post.category === category);
  const categories = Object.entries(BLOG_CATEGORY_META).filter(([key]) => key === category || allPosts.some((post) => post.category === key));

  // Only a confirmed empty result; a failed fetch must not noindex the page.
  const isEmpty = isSuccess && posts.length === 0;

  useSeo({
    title: meta?.title || `Kategorin hittades inte | Hönsgården`,
    description: meta?.description || 'Den här kategorin finns inte. Återgå till bloggen.',
    path: `/blogg/kategori/${category}`,
    ogImage: meta?.ogImage,
    ogImageAlt: meta?.label,
    // Empty categories are thin pages; same rule as the prerender and sitemap.
    noindex: !meta || isEmpty,
    jsonLd: !meta || isEmpty ? undefined : [
      {
        '@type': 'CollectionPage',
        '@id': `https://honsgarden.se/blogg/kategori/${category}`,
        name: meta?.label || category,
        description: meta?.description || '',
        url: `https://honsgarden.se/blogg/kategori/${category}`,
        isPartOf: { '@id': 'https://honsgarden.se/#website' },
        inLanguage: 'sv-SE',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hem', item: 'https://honsgarden.se' },
          { '@type': 'ListItem', position: 2, name: 'Blogg', item: 'https://honsgarden.se/blogg' },
          { '@type': 'ListItem', position: 3, name: meta?.label || category, item: `https://honsgarden.se/blogg/kategori/${category}` },
        ],
      },
    ],
  });

  if (!meta && canonical) return <Navigate replace to={`/blogg/kategori/${canonical}`} />;

  if (!meta) return <NotFound />;

  return (
    <BlogArchive heading={meta.label} intro={meta.description} currentTopic={meta.label} posts={posts}>
      <BlogTopics categories={categories} current={category} />
      <ArticleResults posts={posts} isLoading={isLoading} isError={isError} retry={() => refetch()} empty="Inga artiklar i den här kategorin ännu." />
    </BlogArchive>
  );
}
