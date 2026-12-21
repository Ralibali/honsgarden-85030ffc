import { authenticateCronRequest } from '../_shared/cron-auth.ts';

export function affiliateFeedRequestAllowed(request: Request): boolean {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  const bearer = (request.headers.get('Authorization') ?? '').replace('Bearer ', '').trim();
  const legacyAllowed = Boolean(secret) && (bearer === secret || request.headers.get('x-cron-secret') === secret);
  // The managed helper returns null on success, a Response on rejection.
  return legacyAllowed || authenticateCronRequest(request) === null;
}

export async function affiliateFeedRequestSlug(request: Request): Promise<string | null> {
  const slug = new URL(request.url).searchParams.get('slug');
  if (slug) return slug;
  // Managed schedules send the merchant in a static JSON body.
  const body = await request.json().catch(() => null);
  return body && typeof body.slug === 'string' && /^[a-z0-9-]{1,64}$/.test(body.slug)
    ? body.slug : null;
}
