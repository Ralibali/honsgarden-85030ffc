import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { withBlogCategory } from '@/data/blogCategories.mjs';
import { withoutConsolidatedPosts } from '@/data/blogConsolidation.mjs';
import type { Tables } from '@/integrations/supabase/types';

export type PublicBlogPost = Pick<Tables<'blog_posts'>,
  'id' | 'title' | 'slug' | 'excerpt' | 'cover_image_url' | 'feature_image_url' |
  'category' | 'tags' | 'published_at' | 'reading_time_minutes'
>;

export function usePublicBlogPosts(enabled = true) {
  return useQuery({
    queryKey: ['public-blog-posts'],
    queryFn: async (): Promise<PublicBlogPost[]> => {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('id, title, slug, excerpt, cover_image_url, feature_image_url, category, tags, published_at, reading_time_minutes')
        .eq('is_published', true)
        .order('published_at', { ascending: false });
      if (error) throw error;
      return withoutConsolidatedPosts(data ?? []).map(withBlogCategory);
    },
    enabled,
  });
}
