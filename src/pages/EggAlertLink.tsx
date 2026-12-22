import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

type Status = 'loading' | 'confirmed' | 'unsubscribed' | 'invalid' | 'failed';

/**
 * Tar emot länkarna i äggnotisernas mejl. De pekar på
 * /functions/v1/public-egg-alert, som routeInventory.mjs leder om hit.
 */
export default function EggAlertLink() {
  const [params] = useSearchParams();
  const unsubscribe = params.get('action') === 'unsubscribe';
  const token = params.get('token') ?? '';
  const [status, setStatus] = useState<Status>('loading');
  const [ort, setOrt] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (!token) { setStatus('invalid'); return; }
    setStatus('loading');
    try {
      const { data, error } = unsubscribe
        ? await supabase.rpc('unsubscribe_public_egg_alert', { p_token: token })
        : await supabase.rpc('confirm_public_egg_alert', { p_token: token });
      if (error) throw error;
      const result = data as { ok?: boolean; ort_name?: string | null } | null;
      // En använd avregistreringslänk är redan borttagen: utfallet är detsamma.
      if (unsubscribe) { setStatus('unsubscribed'); return; }
      setOrt(result?.ort_name ?? null);
      setStatus(result?.ok ? 'confirmed' : 'invalid');
    } catch {
      setStatus('failed');
    }
  }, [token, unsubscribe]);

  useEffect(() => {
    document.title = 'Äggnotis – Hönsgården';
    void run();
  }, [run]);

  const done = status === 'confirmed' || status === 'unsubscribed';

  return (
    <main id="main-content" className="grid min-h-dvh place-items-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm" role="status" aria-busy={status === 'loading'}>
        {status === 'loading' ? (
          <>
            <Loader2 aria-hidden="true" className="mx-auto h-10 w-10 animate-spin text-primary" />
            <p className="mt-4 text-muted-foreground">{unsubscribe ? 'Avregistrerar…' : 'Bekräftar din äggnotis…'}</p>
          </>
        ) : (
          <>
            <div className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${done ? 'bg-primary/10' : 'bg-destructive/10'}`}>
              {done
                ? <CheckCircle2 aria-hidden="true" className="h-7 w-7 text-primary" />
                : <XCircle aria-hidden="true" className="h-7 w-7 text-destructive" />}
            </div>
            {status === 'confirmed' && (
              <>
                <h1 className="mt-4 font-serif text-2xl">Din äggnotis är på</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Vi mejlar dig när det finns färska ägg till salu{ort ? <> nära <strong className="text-foreground">{ort}</strong></> : ' nära dig'}.
                </p>
              </>
            )}
            {status === 'unsubscribed' && (
              <>
                <h1 className="mt-4 font-serif text-2xl">Du är avregistrerad</h1>
                <p className="mt-2 text-sm text-muted-foreground">Vi mejlar dig inte fler äggnotiser.</p>
              </>
            )}
            {status === 'invalid' && (
              <>
                <h1 className="mt-4 font-serif text-2xl">Länken gäller inte</h1>
                <p className="mt-2 text-sm text-muted-foreground">Beställ en ny äggnotis på kartan, så får du en ny länk.</p>
              </>
            )}
            {status === 'failed' && (
              <>
                <h1 className="mt-4 font-serif text-2xl">Det gick inte att nå Hönsgården</h1>
                <Button className="mt-6" onClick={() => void run()}>Försök igen</Button>
              </>
            )}
            {status !== 'failed' && <Button asChild className="mt-6"><Link to="/karta">Öppna äggkartan</Link></Button>}
          </>
        )}
      </div>
    </main>
  );
}
