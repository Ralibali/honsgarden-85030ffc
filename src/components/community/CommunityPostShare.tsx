import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { communityPostLink } from '@/lib/community';

export default function CommunityPostShare({ postId }: { postId: string }) {
  const [copyFailed, setCopyFailed] = useState(false);
  const link = communityPostLink(postId);

  async function copyLink() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(link);
      setCopyFailed(false);
      toast({ title: 'Länken till inlägget är kopierad' });
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <div className="contents">
      <button type="button" className="flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors"
        aria-label="Kopiera länk till inlägget" onClick={() => void copyLink()}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Kopiera länk</span>
      </button>
      {copyFailed && (
        <div role="alert" className="basis-full min-w-0 space-y-2 text-sm">
          <p>Det gick inte att kopiera automatiskt. Markera och kopiera länken:</p>
          <Input aria-label="Länk till inlägget" readOnly value={link} onFocus={event => event.currentTarget.select()} />
        </div>
      )}
    </div>
  );
}
