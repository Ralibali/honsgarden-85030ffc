import { hasNativeRecoverySession, clearNativeRecoverySession } from '@/lib/nativeAuth';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useSeo } from '@/hooks/useSeo';
import { getRecoveryLinkStatus } from '@/lib/resetPasswordLink';
import logoHonsgarden from '@/assets/logo-honsgarden.png';

const VERIFY_TIMEOUT_MS = 10_000;

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [error, setError] = useState('');
  const [linkIssue, setLinkIssue] = useState<'missing' | 'invalid' | null>(null);

  useSeo({
    title: 'Återställ lösenord | Hönsgården',
    description: 'Ange ditt nya lösenord.',
    path: '/reset-password',
    noindex: true,
  });

  useEffect(() => {
    const status = hasNativeRecoverySession() ? 'present' : getRecoveryLinkStatus();
    if (status === 'missing') {
      setLinkIssue('missing');
      return;
    }
    if (status === 'error') {
      setLinkIssue('invalid');
      return;
    }

    let active = true;
    const timeoutId = window.setTimeout(() => {
      if (active) setLinkIssue('invalid');
    }, VERIFY_TIMEOUT_MS);
    const ready = () => {
      if (!active) return;
      window.clearTimeout(timeoutId);
      setSessionReady(true);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        ready();
      }
    });

    supabase.auth.getSession().then(({ data: { session }, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setLinkIssue('invalid');
      else if (session) {
        ready();
      }
    }).catch(() => {
      if (active) setLinkIssue('invalid');
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      window.clearTimeout(timeoutId);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    if (password.length < 8) {
      setError('Lösenordet måste vara minst 8 tecken.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Lösenorden matchar inte.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      clearNativeRecoverySession();
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Något gick fel.');
    } finally {
      setLoading(false);
    }
  };

  const showForm = success || sessionReady;
  const showLinkError = !showForm && linkIssue !== null;

  return (
    <main id="main-content" tabIndex={-1} className="min-h-dvh bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-3">
          <img src={logoHonsgarden} alt="Hönsgården" className="h-12" />
          <h1 className="text-2xl font-display font-bold text-foreground">Återställ lösenord</h1>
        </div>

        {success ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-4" role="status">
            <CheckCircle className="h-12 w-12 text-primary mx-auto" />
            <p className="text-foreground font-medium">Lösenordet har uppdaterats!</p>
            <Button asChild className="w-full"><Link to="/app">Öppna min hönsgård</Link></Button>
          </div>
        ) : showLinkError ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-4" role="alert">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto" />
            <p className="text-foreground font-medium">Länken saknas eller är ogiltig</p>
            <p className="text-muted-foreground text-sm">
              Öppna länken från e-postmeddelandet, eller begär en ny återställningslänk.
            </p>
            <Button asChild className="w-full">
              <Link to="/login?mode=forgot">Begär en ny länk</Link>
            </Button>
          </div>
        ) : !sessionReady ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-4" role="status" aria-busy="true">
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
            <p className="text-muted-foreground text-sm">Verifierar länk…</p>
            <p className="text-muted-foreground text-xs">Om det tar lång tid kan länken ha gått ut. Begär en ny via inloggningssidan.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-6 space-y-4" aria-busy={loading}>
            <div className="space-y-2">
              <Label htmlFor="password">Nytt lösenord</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10"
                  placeholder="Minst 8 tecken"
                  required
                  autoFocus
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">Bekräfta lösenord</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-10"
                  placeholder="Upprepa lösenordet"
                  required
                />
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Uppdatera lösenord
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
