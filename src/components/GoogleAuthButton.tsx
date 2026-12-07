import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { rememberEggLogOAuth } from '@/lib/eggLogEntry';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';

/** Googles officiella flerfärgs-logotyp enligt deras brandriktlinjer. */
function GoogleLogo() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

interface GoogleAuthButtonProps {
  mode?: 'login' | 'register';
  openEggLog?: boolean;
}

/** "Fortsätt med Google" – Supabase OAuth med spårning och felhantering. */
export default function GoogleAuthButton({ mode = 'login', openEggLog = false }: GoogleAuthButtonProps) {
  const { loginWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      rememberEggLogOAuth(openEggLog);
      await loginWithGoogle(mode);
    } catch (err) {
      rememberEggLogOAuth(false);
      setLoading(false);
      toast({
        title: 'Google-inloggning misslyckades',
        description: err instanceof Error ? err.message : 'Försök igen eller använd e-post.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleClick}
      disabled={loading}
      className="w-full h-12 rounded-xl gap-3 font-medium bg-background hover:bg-muted/50 border-border/80 shadow-sm"
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleLogo />}
      {mode === 'register' ? 'Skapa konto med Google' : 'Fortsätt med Google'}
    </Button>
  );
}

/** "eller med e-post"-avdelare mellan OAuth och formulär. */
export function AuthDivider({ text = 'eller med e-post' }: { text?: string }) {
  return (
    <div className="relative flex items-center gap-3 py-1" aria-hidden="true">
      <div className="flex-1 border-t border-border/60" />
      <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{text}</span>
      <div className="flex-1 border-t border-border/60" />
    </div>
  );
}
