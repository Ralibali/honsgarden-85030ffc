import { Button } from '@/components/ui/button';
import { AlertCircle, Loader2 } from 'lucide-react';

export default function QueryNotice({ title, loading = false, onRetry }: { title: string; loading?: boolean; onRetry?: () => void }) {
  return (
    <div role={loading ? 'status' : 'alert'} aria-busy={loading} className={`my-6 rounded-2xl border p-6 space-y-3 ${loading ? 'bg-card' : 'border-destructive/20 bg-destructive/5'}`}>
      <p className="font-medium flex items-center gap-2">{loading ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" aria-hidden="true" /> : <AlertCircle className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />}{title}</p>
      {!loading && <p className="text-sm text-muted-foreground">Uppgifterna kunde inte hämtas. Kontrollera din anslutning och försök igen.</p>}
      {onRetry && !loading && <Button variant="outline" onClick={onRetry}>Försök igen</Button>}
    </div>
  );
}
