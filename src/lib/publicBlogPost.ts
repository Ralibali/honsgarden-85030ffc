import { supabase } from '@/integrations/supabase/client';
import { withBlogCategory } from '@/data/blogCategories.mjs';

export async function fetchPublicBlogPost(slug: string) {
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
}

type PublicBlogPost = Awaited<ReturnType<typeof fetchPublicBlogPost>>;
let preloaded: { slug: string; post: PublicBlogPost; fetchedAt: number } | undefined;

/** Hämta artikeln innan React tar över den färdiga HTML-sidan. */
export async function preloadPublicBlogPost(slug: string) {
  preloaded = { slug, post: await fetchPublicBlogPost(slug), fetchedAt: Date.now() };
}

export function preloadedPublicBlogPost(slug: string | undefined) {
  return preloaded && preloaded.slug === slug ? preloaded : undefined;
}
