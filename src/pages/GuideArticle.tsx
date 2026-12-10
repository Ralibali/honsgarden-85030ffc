import ContentToc from '@/components/ContentToc';
import LandingNavbar from '@/components/LandingNavbar';
import React, { lazy, Suspense, useMemo, useState, useEffect } from 'react';
import { useParams, Link, Navigate, useNavigationType } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import ShareButtons from '@/components/ShareButtons';
import LandingFooter from '@/components/LandingFooter';
import ArticleCta from '@/components/blog/ArticleCta';
import DigitalGuideCard from '@/components/blog/DigitalGuideCard';
import ReviewedProductAd from '@/components/blog/ReviewedProductAd';
import ArticleProductLinks from '@/components/blog/ArticleProductLinks';
import { articleResourcesFor, injectArticleGuideLinks } from '@/lib/articleResources.mjs';
import { digitalGuideAudienceForArticle } from '@/lib/digitalGuidePlacements.mjs';
import { linkGlossaryMentions, linkInternalMentions } from '@/lib/articleAutoLinks';
import { useAuth } from '@/hooks/useAuth';
import { useShowAds } from '@/hooks/useShowAds';
import { useSmartAffiliateCatalog } from '@/hooks/useSmartAffiliateCatalog';
import { linkProductMentions } from '@/lib/inTextProductLinks';
import type { SmartAffiliateProduct } from '@/lib/smartAffiliate';
import RecommendedProducts from '@/components/affiliate/RecommendedProducts';
import { trackAffiliateClick } from '@/lib/affiliateTracking';
import { renderBlogMarkdown, stripDuplicateTitleHeading, injectBreedFigures, heroForPost, slugifyHeading, isHtmlContent } from '@/lib/blogMarkdown';
import { injectContextualRegisterCta } from '@/lib/contextualRegisterCtas';
import { rewriteNakedShopAffiliateHrefs, shopMerchantFromHref } from '@/lib/adtractionShopLinks';
import { trackOutboundShopClick } from '@/lib/outboundShopClicks';
import { documentTitleForPath } from '@/lib/prerenderTopicPages';
import { allowsAutomaticProductPlacements, isReviewedEditorialArticle } from '@/lib/editorialPlacementPolicy';
import { AD_DISCLOSURE_TEXT, extractFaqPairs, faqPageJsonLd, formatSwedishDate, relatedPosts } from '@/lib/prerenderBlogHub.mjs';
import NotFound from './NotFound';
import { RETIRED_BLOG_SLUGS, consolidatedBlogTarget, rewriteConsolidatedBlogLinks, withoutConsolidatedPosts } from '@/data/blogConsolidation.mjs';
import { blogCategoryLabel, withBlogCategory } from '@/data/blogCategories.mjs';
const BlogComments = lazy(() => import('@/components/BlogComments'));

/**
 * Event-delegerar klick på affiliate-länkar inom artikelns prose-container
 * (glossary-länkar, inline-länkar i markdown etc). Loggar advertiser baserat på href.
 */
function handleProseAffiliateClick(
  e: React.MouseEvent<HTMLDivElement>,
  slug: string,
) {
  if (e.defaultPrevented || !((e.type === 'click' && e.button === 0) || (e.type === 'auxclick' && e.button === 1))) return;
  const target = e.target as HTMLElement | null;
  const anchor = target?.closest('a') as HTMLAnchorElement | null;
  if (!anchor) return;
  const href = anchor.href;
  if (!href) return;

  trackOutboundShopClick(href, slug);

  // Identifiera affiliate-länkar: sponsored rel ELLER känd tracking-domän
  const rel = (anchor.getAttribute('rel') || '').toLowerCase();
  const isSponsored = rel.includes('sponsored');
  const hrefLower = href.toLowerCase();
  let advertiser: string | null = shopMerchantFromHref(href);
  if (!advertiser) {
    if (hrefLower.includes('adtraction')) advertiser = 'adtraction';
    else if (hrefLower.includes('awin')) advertiser = 'awin';
    else if (hrefLower.includes('tradedoubler')) advertiser = 'tradedoubler';
  }

  if (!isSponsored && !advertiser) return;

  trackAffiliateClick({
    advertiser: advertiser || 'unknown',
    source: 'glossary',
    slug,
    href,
  });
}

/** Sanitize and render content – supports both raw HTML and Markdown */
function renderContent(
  content: string,
  postTitle: string,
  otherPosts?: { title: string; slug: string }[],
  glossary?: { keyword: string; url: string; rel: string }[],
  slug?: string,
  showAds = false,
  productCatalog: SmartAffiliateProduct[] = [],
): string {
  // Internal links to merged articles point straight at their target.
  let raw = rewriteConsolidatedBlogLinks(isHtmlContent(content) ? content : renderBlogMarkdown(content));
  // Ta bort inledande rubrik som bara upprepar artikelns titel
  raw = stripDuplicateTitleHeading(raw, postTitle);
  raw = raw.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h[23]>/gi, (full, level, attrs, inner) => {
    if (/\sid=/.test(attrs)) return full;
    const text = inner.replace(/<[^>]+>/g, '').trim();
    return `<h${level}${attrs} id="${slugifyHeading(text)}">${inner}</h${level}>`;
  });

  // Glossary keywords chosen for this article (affiliate keywords → links).
  if (glossary && glossary.length > 0) raw = linkGlossaryMentions(raw, glossary);

  // Internal links from whole title phrases and slugs; never generic single words.
  if (otherPosts && otherPosts.length > 0) raw = linkInternalMentions(raw, otherPosts, { currentSlug: slug });

  // In-text product links: first mention of a product type → matching product (ads, non-Plus only).
  if (showAds && slug && !articleResourcesFor(slug) && allowsAutomaticProductPlacements(slug)) {
    raw = linkProductMentions(raw, productCatalog, { slug, title: postTitle });
  }

  // Rasbilder efter matchande h3-rubriker (t.ex. "### 1. Hedemora" → bild på Hedemora)
  raw = injectBreedFigures(raw);

  // Wrap already-present naked shop hrefs. Reviewed editorial guides keep
  // their individually reviewed links (slug allowlists only).
  raw = rewriteNakedShopAffiliateHrefs(raw, slug, { sitewide: !slug || !isReviewedEditorialArticle(slug) });

  raw = injectContextualRegisterCta(raw, slug);
  raw = injectArticleGuideLinks(raw, slug, otherPosts ?? []);
  // The "Annons" box is an ad unit; Plus customers do not see ads.


  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    doc.querySelectorAll('.blog-toc, nav[aria-label="Innehåll"]').forEach(node => node.remove());
    doc.querySelectorAll('table').forEach(table => {
      const wrapper = doc.createElement('div');
      wrapper.className = 'table-scroll'; wrapper.tabIndex = 0;
      wrapper.setAttribute('role', 'region'); wrapper.setAttribute('aria-label', 'Tabell – scrolla i sidled');
      table.style.minWidth = `${Math.max(560, table.querySelectorAll('thead th').length * 105)}px`;
      table.replaceWith(wrapper); wrapper.append(table);
    });
    raw = doc.body.innerHTML;
  }
  return DOMPurify.sanitize(raw, {
    ADD_TAGS: ['video', 'source', 'picture', 'details', 'summary'],
    ADD_ATTR: ['loading', 'target', 'rel', 'title', 'id'],
    FORBID_TAGS: ['iframe', 'object', 'embed', 'form', 'input'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

function ReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const article = document.getElementById('guide-article-content');
    if (!article) return;
    const update = () => {
      const { top, height } = article.getBoundingClientRect();
      const visible = window.innerHeight - top;
      setProgress(Math.round(100 * Math.min(1, Math.max(0, visible / Math.max(1, height)))));
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(article);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 h-0.5" aria-hidden="true">
      <div className="h-full origin-left bg-primary" style={{ transform: `scaleX(${progress / 100})` }} />
    </div>
  );
}

/** Merged articles (src/data/blogConsolidation.mjs) redirect to their target. */
export default function GuideArticle() {
  const { slug } = useParams<{ slug: string }>();
  if (RETIRED_BLOG_SLUGS.includes(slug)) return <NotFound />;
  const target = consolidatedBlogTarget(slug);
  if (target) return <Navigate to={target} replace />;
  return <GuideArticlePage />;
}

function GuideArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigationType = useNavigationType();
  const { isAuthenticated } = useAuth();
  const showAds = useShowAds();
  const productCatalog = useSmartAffiliateCatalog();

  // Fetch current post
  const { data: post, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['blog-post', slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('*')
        .eq('slug', slug)
        .eq('is_published', true)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      // Fetch author name
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('user_id', data.author_id)
        .single();
      return withBlogCategory({ ...data, author_name: profile?.display_name || 'Hönsgården' });
    },
    enabled: !!slug,
  });

  // Fetch all published posts for internal linking + related posts
  const { data: allPosts = [] } = useQuery({
    queryKey: ['all-published-posts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('id, title, slug, excerpt, cover_image_url, feature_image_url, category, tags, published_at')
        .eq('is_published', true)
        .order('published_at', { ascending: false });
      if (error) throw error;
      return withoutConsolidatedPosts(data ?? []).map(withBlogCategory);
    },
  });

  // Fetch glossary for auto-linking keywords – only those selected for this post
  const postGlossaryIds: string[] = (post as any)?.glossary_ids || [];
  const { data: glossary = [] } = useQuery({
    queryKey: ['link-glossary', postGlossaryIds],
    queryFn: async () => {
      if (postGlossaryIds.length === 0) return [];
      const { data, error } = await supabase
        .from('link_glossary')
        .select('keyword, url, rel')
        .eq('is_active', true)
        .in('id', postGlossaryIds);
      if (error) throw error;
      return data as { keyword: string; url: string; rel: string }[];
    },
    enabled: !!post,
  });

  const readingMinutes = post?.reading_time_minutes || Math.max(1, Math.ceil((post?.word_count || post?.content?.replace(/<[^>]+>/g, '').split(/\s+/).length || 0) / 220));

  useEffect(() => {
    if (!post?.id || navigationType !== 'PUSH' || window.location.hash) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [post?.id, navigationType]);

  const renderedArticleHtml = useMemo(() => {
    if (!post) return '';
    return renderContent(
      post.content,
      post.title,
      allPosts.filter(p => p.slug !== slug).map(p => ({ title: p.title, slug: p.slug })),
      glossary,
      slug,
      showAds,
      productCatalog,
    );
  }, [post, allPosts, glossary, slug, showAds, productCatalog]);

  // SEO - full OG, Twitter, hreflang, JSON-LD with Article + FAQ + Product + BreadcrumbList
  React.useEffect(() => {
    if (!post) return;
    const BASE = 'https://honsgarden.se';
    const fullUrl = `${BASE}/blogg/${post.slug}`;
    const pageTitle = documentTitleForPath(`/blogg/${post.slug}`, `${post.title} | Hönsgården`);
    const pageDesc = post.meta_description || post.excerpt || '';
    const featureImage = heroForPost(post);
    const imageUrl = featureImage.startsWith('http') ? featureImage : `${BASE}${featureImage}`;

    const createdElements: HTMLElement[] = [];

    const setMeta = (attr: string, key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
        createdElements.push(el);
      }
      el.setAttribute('content', content);
    };

    // Update the prerendered hreflang tag in place instead of adding a duplicate.
    const upsertAlternate = (href: string, hreflang: string) => {
      let el = document.head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hreflang}"]`);
      if (!el) {
        el = document.createElement('link');
        el.rel = 'alternate';
        el.setAttribute('hreflang', hreflang);
        document.head.appendChild(el);
        createdElements.push(el);
      }
      el.href = href;
    };

    // Title
    document.title = pageTitle;

    // Core meta
    setMeta('name', 'description', pageDesc);
    setMeta('name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');

    // Canonical + hreflang
    // SeoCanonical owns the canonical, including the adopted prerendered tag.
    upsertAlternate(fullUrl, 'sv');
    upsertAlternate(fullUrl, 'x-default');

    // OG tags
    setMeta('property', 'og:title', pageTitle);
    setMeta('property', 'og:description', pageDesc);
    setMeta('property', 'og:url', fullUrl);
    setMeta('property', 'og:type', 'article');
    setMeta('property', 'og:site_name', 'Hönsgården');
    setMeta('property', 'og:locale', 'sv_SE');
    setMeta('property', 'og:image', imageUrl);
    setMeta('property', 'og:image:alt', post.title);

    // Article meta
    if (post.published_at) setMeta('property', 'article:published_time', post.published_at);
    if (post.updated_at) setMeta('property', 'article:modified_time', post.updated_at);
    setMeta('property', 'article:author', 'Hönsgården');
    if (post.category) setMeta('property', 'article:section', blogCategoryLabel(post.category) || post.category);
    if (post.tags) {
      post.tags.forEach((tag: string) => {
        const el = document.createElement('meta');
        el.setAttribute('property', 'article:tag');
        el.setAttribute('content', tag);
        document.head.appendChild(el);
        createdElements.push(el);
      });
    }

    // Twitter Card
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', pageTitle);
    setMeta('name', 'twitter:description', pageDesc);
    setMeta('name', 'twitter:image', imageUrl);
    setMeta('name', 'twitter:image:alt', post.title);

    // AI citation meta
    setMeta('name', 'citation_title', post.title);
    setMeta('name', 'citation_author', 'Hönsgården');
    setMeta('name', 'citation_language', 'sv');
    if (post.published_at) setMeta('name', 'citation_date', post.published_at.split('T')[0]);

    // JSON-LD @graph
    const graph: any[] = [
      {
        '@type': 'Article',
        '@id': `${fullUrl}#article`,
        headline: post.title,
        description: pageDesc,
        image: { '@type': 'ImageObject', url: imageUrl },
        datePublished: post.published_at,
        dateModified: post.updated_at || post.published_at,
        author: [
          { '@type': 'Organization', name: 'Hönsgården', url: BASE, '@id': `${BASE}/#organization` },
          ...(post.author_name && post.author_name !== 'Hönsgården' ? [{ '@type': 'Person', name: post.author_name }] : []),
        ],
        publisher: {
          '@type': 'Organization',
          name: 'Hönsgården',
          url: BASE,
          '@id': `${BASE}/#organization`,
          logo: { '@type': 'ImageObject', url: `${BASE}/logo.png`, width: 1920, height: 1024 },
        },
        mainEntityOfPage: { '@type': 'WebPage', '@id': fullUrl },
        isPartOf: { '@id': `${BASE}/#website` },
        inLanguage: 'sv-SE',
        ...(post.meta_keywords ? { keywords: post.meta_keywords } : post.tags && post.tags.length > 0 ? { keywords: post.tags.join(', ') } : {}),
        wordCount: post.word_count || post.content.replace(/<[^>]+>/g, '').split(/\s+/).length,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hem', item: BASE },
          { '@type': 'ListItem', position: 2, name: 'Blogg', item: `${BASE}/blogg` },
          ...(post.category ? [{ '@type': 'ListItem', position: 3, name: blogCategoryLabel(post.category) || post.category, item: `${BASE}/blogg/kategori/${post.category}` }] : []),
          { '@type': 'ListItem', position: post.category ? 4 : 3, name: post.title, item: fullUrl },
        ],
      },
      {
        '@type': 'WebPage',
        '@id': fullUrl,
        url: fullUrl,
        name: pageTitle,
        isPartOf: { '@id': `${BASE}/#website` },
        primaryImageOfPage: { '@type': 'ImageObject', url: imageUrl },
        datePublished: post.published_at,
        dateModified: post.updated_at || post.published_at,
        inLanguage: 'sv-SE',
      },
    ];

    // Same FAQ extraction as the prerendered first-byte HTML.
    const faqPage = faqPageJsonLd(extractFaqPairs(post.content));
    if (faqPage) graph.push(faqPage);
    let match;

    // Extract HowTo schema from ordered lists in guide/nyborjare category
    if (['guide', 'nyborjare', 'tips', 'utrustning', 'foder'].includes(post.category)) {
      // Look for <ol> with <li> items as steps
      const olRegex = /<ol[^>]*>([\s\S]*?)<\/ol>/gi;
      let olMatch;
      const steps: { name: string; text: string }[] = [];
      while ((olMatch = olRegex.exec(post.content)) !== null) {
        const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
        let liMatch;
        while ((liMatch = liRegex.exec(olMatch[1])) !== null) {
          const text = liMatch[1].replace(/<[^>]+>/g, '').trim();
          if (text.length > 10) {
            const name = text.length > 80 ? text.substring(0, 80) + '…' : text;
            steps.push({ name, text });
          }
        }
      }
      // Fallback: look for h2/h3 + paragraph patterns as steps
      if (steps.length < 2) {
        const stepRegex = /<h[23][^>]*>(?:Steg\s*\d+[:\.\s]*|(\d+)[.\s]+)?([\s\S]*?)<\/h[23]>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
        let stepMatch;
        while ((stepMatch = stepRegex.exec(post.content)) !== null) {
          const name = (stepMatch[2] || '').replace(/<[^>]+>/g, '').trim();
          const text = (stepMatch[3] || '').replace(/<[^>]+>/g, '').trim();
          if (name && text) steps.push({ name, text });
        }
      }
      if (steps.length >= 2) {
        graph.push({
          '@type': 'HowTo',
          name: post.title,
          description: pageDesc,
          image: imageUrl,
          step: steps.map((s, i) => ({
            '@type': 'HowToStep',
            position: i + 1,
            name: s.name,
            text: s.text,
          })),
        });
      }
    }

    // Extract Product schema from product cards/tables in content
    const productRegex = /<(?:h4|span)[^>]*class="(?:product-card-title|pct-product-name)"[^>]*>([\s\S]*?)<\/(?:h4|span)>/gi;
    const priceRegex = /<span[^>]*class="(?:product-card-price|pct-price)"[^>]*>([\s\S]*?)<\/span>/gi;
    const productNames: string[] = [];
    const productPrices: string[] = [];
    while ((match = productRegex.exec(post.content)) !== null) {
      productNames.push(match[1].replace(/<[^>]+>/g, '').trim());
    }
    while ((match = priceRegex.exec(post.content)) !== null) {
      productPrices.push(match[1].replace(/<[^>]+>/g, '').trim());
    }
    if (productNames.length > 0) {
      const itemList = {
        '@type': 'ItemList',
        name: `Produkter i ${post.title}`,
        itemListElement: productNames.map((name, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Product',
            name,
            ...(productPrices[i] ? {
              offers: {
                '@type': 'Offer',
                priceCurrency: 'SEK',
                price: productPrices[i].replace(/[^\d,]/g, '').replace(',', '.'),
                availability: 'https://schema.org/InStock',
              },
            } : {}),
          },
        })),
      };
      graph.push(itemList);
    }

    const jsonLd = { '@context': 'https://schema.org', '@graph': graph };
    let script = document.getElementById('json-ld-article') as HTMLScriptElement;
    if (!script) {
      script = document.createElement('script');
      script.id = 'json-ld-article';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
      createdElements.push(script);
    }
    script.textContent = JSON.stringify(jsonLd);

    return () => {
      document.title = 'Hönsgården';
      createdElements.forEach(el => el.remove());
      document.getElementById('json-ld-article')?.remove();
    };
  }, [post]);

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-[#faf4ed] dark:bg-background">
        <LandingNavbar />
        <main id="main-content" tabIndex={-1} className="mx-auto !max-w-6xl px-5 pt-20 sm:px-6">
          <Link to="/blogg" className="inline-flex min-h-11 items-center gap-2 text-sm text-primary">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />Tillbaka till bloggen
          </Link>
          <div role="status" className="flex items-center gap-3 py-16 text-muted-foreground">
            <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
            <span>Hämtar artikeln</span>
          </div>
        </main>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="min-h-dvh bg-background">
        <LandingNavbar />
        <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-[65vh] !max-w-xl flex-col items-start justify-center gap-5 px-5 pb-12 pt-28">
          <h1 className="font-serif text-3xl text-foreground">
            {isError ? 'Artikeln kunde inte hämtas' : 'Artikeln hittades inte'}
          </h1>
          <div className="flex flex-wrap items-center gap-4">
            {isError && (
              <Button onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? 'Hämtar…' : 'Försök igen'}
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/blogg"><ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />Tillbaka till bloggen</Link>
            </Button>
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  const categoryLabel = blogCategoryLabel(post.category);
  const updated = Date.parse(post.updated_at) - Date.parse(post.published_at) > 24 * 60 * 60 * 1000;
  const seenImages = new Set<string>();
  const related = relatedPosts(post, allPosts, allPosts.length).filter(item => {
    const image = heroForPost(item);
    if (seenImages.has(image)) return false;
    seenImages.add(image);
    return true;
  }).slice(0, 3);

  return (
    <div className="min-h-dvh bg-[#faf4ed] dark:bg-background">
      <ReadingProgress key={post.slug} />
      <LandingNavbar />
      <main id="main-content" tabIndex={-1} className="mx-auto !max-w-6xl px-5 pb-14 pt-20 sm:px-6 sm:pb-20">
        <article id="guide-article">
          <header className="mb-7 border-b border-border pb-7 sm:mb-10 sm:pb-10">
            <nav aria-label="Brödsmulor" className="mb-3 flex flex-wrap items-center gap-x-3 text-sm text-[#005448] dark:text-primary">
              <Link to="/blogg" className="inline-flex min-h-11 items-center gap-1.5 hover:underline">
                <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Blogg
              </Link>
              {categoryLabel && <>
                <span aria-hidden="true" className="text-muted-foreground">/</span>
                <Link className="inline-flex min-h-11 items-center hover:underline" to={`/blogg/kategori/${post.category}`}>{categoryLabel}</Link>
              </>}
            </nav>
            <div className="grid items-center gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:gap-10">
              <div className="min-w-0">
                <h1 className="text-balance font-serif text-3xl leading-[1.12] text-[#00372d] dark:text-foreground sm:text-4xl lg:text-5xl">
                  {post.title}
                </h1>
                {post.excerpt && <p className="mt-4 max-w-prose text-base leading-relaxed text-foreground/80 sm:text-lg">{post.excerpt}</p>}
                <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{post.author_name}</span>
                  {post.published_at && <time dateTime={post.published_at}>{formatSwedishDate(post.published_at)}</time>}
                  <span>{readingMinutes} min läsning</span>
                </div>
                {updated && <p className="mt-1 text-sm text-muted-foreground">
                  Uppdaterad <time dateTime={post.updated_at}>{formatSwedishDate(post.updated_at)}</time>
                </p>}
              </div>
              <img
                src={heroForPost(post)}
                alt={post.title}
                className="aspect-[2/1] w-full rounded-lg object-cover md:aspect-[4/3]"
                width={1200}
                height={675}
                loading="eager"
                decoding="async"
                {...{ fetchpriority: 'high' }}
              />
            </div>
          </header>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,43rem)_minmax(0,1fr)] lg:gap-x-14">
            <ContentToc key={post.slug} target="#guide-article-content" />
            <div className="w-full min-w-0 max-w-[43rem] lg:col-start-1 lg:row-start-1">
              <p className="mb-5 text-sm leading-relaxed text-muted-foreground">{AD_DISCLOSURE_TEXT}</p>
              <div
                id="guide-article-content"
                className="prose-custom [overflow-wrap:break-word] [&_p>a:not([class])]:underline [&_li>a:not([class])]:underline [&_a]:underline-offset-2"
                dangerouslySetInnerHTML={{ __html: renderedArticleHtml }}
                onClick={(e) => handleProseAffiliateClick(e, post.slug)}
                onAuxClick={(e) => handleProseAffiliateClick(e, post.slug)}
              />
              {articleResourcesFor(post.slug)
                ? <ArticleProductLinks slug={post.slug} catalog={productCatalog} />
                : <ReviewedProductAd slug={post.slug} />}
              {post.slug === 'honsvakt-checklista-overlamning' && (
                <p className="mt-6 text-sm text-muted-foreground">AI-assisterad originalguide, skriven med ChatGPT. Arbetsmallen är ett redaktionellt förslag.</p>
              )}
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                {post.tags?.length > 0 && <nav aria-label="Artikelns taggar" className="flex flex-wrap gap-x-3">
                  {post.tags.map(tag => (
                    <Link key={tag} className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4" to={`/blogg/tagg/${encodeURIComponent(tag)}`}>#{tag}</Link>
                  ))}
                </nav>}
                <div className="[&_a]:min-h-11 [&_a]:min-w-11 [&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center">
                  <ShareButtons url={`https://honsgarden.se/blogg/${post.slug}`} title={post.title} description={post.excerpt || ''} />
                </div>
              </div>
            </div>
          </div>
        </article>

        {related.length > 0 && (
          <section aria-labelledby="related-guides" className="mt-10 border-y border-border py-6 sm:py-8">
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 id="related-guides" className="font-serif text-2xl text-[#00372d] dark:text-foreground">Fler artiklar</h2>
              <Link to="/blogg" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm text-primary underline underline-offset-4">Alla guider <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
            </div>
            <ul className="grid gap-x-7 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {related.map(item => (
                <li key={item.slug}>
                  <Link to={`/blogg/${item.slug}`} className="group flex h-full items-center gap-3">
                    <img src={heroForPost(item)} alt="" width={88} height={76} loading="lazy" className="h-[4.75rem] w-[5.5rem] shrink-0 rounded-md object-cover" />
                    <span className="min-w-0 space-y-1">
                      {blogCategoryLabel(item.category) && <span className="block text-xs text-muted-foreground">{blogCategoryLabel(item.category)}</span>}
                      <span className="block font-serif leading-snug text-foreground group-hover:underline">{item.title}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="max-w-[43rem]">
          {digitalGuideAudienceForArticle(post.slug) && (
            <DigitalGuideCard audience={digitalGuideAudienceForArticle(post.slug)} placement="blog_article" />
          )}
          {showAds && !articleResourcesFor(post.slug) && allowsAutomaticProductPlacements(post.slug) && (
            <RecommendedProducts
              slug={post.slug}
              title={post.title}
              content={`${post.excerpt || ''} ${renderedArticleHtml || ''}`}
              category={post.category}
              tags={post.tags}
              excerpt={post.excerpt}
            />
          )}
          <Suspense fallback={<Loader2 aria-label="Hämtar kommentarer" className="mt-8 h-5 w-5 animate-spin text-muted-foreground" />}>
            <BlogComments postId={post.id} />
          </Suspense>
          {!isAuthenticated && <ArticleCta category={post.category} variant="final" />}
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
