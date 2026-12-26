import LandingNavbar from '@/components/LandingNavbar';
import LandingFooter from '@/components/LandingFooter';
import { pendingAccountLink } from '@/lib/linkedApps';
import { loginErrorMessage } from '@/lib/loginError';
import { clearPendingAuthDestination, loginDestination, rememberAuthDestination } from '@/lib/authDestination';
import { isNativeIos, isNativePlatform } from '@/lib/nativePlatform';
import { getNativeAuthRedirect } from '@/lib/nativeAuth';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSeo } from '@/hooks/useSeo';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { parseAnalyticsSource, trackEvent } from '@/lib/analytics';
import heroFarm from '@/assets/hero-farm.webp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Egg, ArrowRight, Mail, Lock, User, Loader2, Gift, MapPin, BarChart3, Coins } from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { CountrySelect } from '@/components/CountrySelect';
import { COUNTRIES, detectTimezone, type CountryCode } from '@/lib/countries';
import { validatePostalCode } from '@/lib/postalCode';
import { normalizeReferralCode } from '@/lib/referral';
import { isInternationalDomain, defaultCountryForRegion } from '@/lib/brand';
import GoogleAuthButton, { AuthDivider } from '@/components/GoogleAuthButton';
import AppleAuthButton from '@/components/AppleAuthButton';
import TurnstileField, { type TurnstileFieldHandle } from '@/components/auth/TurnstileField';
import { authCaptchaSiteKey, captchaOptions } from '@/lib/authCaptcha';

type AuthMode = 'welcome' | 'login' | 'register' | 'forgot' | 'confirm';
const readAuthMode = (mode: string | null): AuthMode => mode === 'register' || mode === 'login' || mode === 'forgot' || mode === 'confirm' ? mode : 'welcome';
const TERMS_VERSION = '2026-07-12';

export default function Login() {
  const ios = isNativeIos();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { login, register, isAuthenticated, loading: authLoading } = useAuth();

  useSeo({
    title: 'Logga in eller skapa konto | Hönsgården',
    description: 'Logga in på Hönsgården eller skapa ett gratis konto för att börja logga ägg, höns och foder.',
    path: '/login',
    noindex: true,
  });

  const selectedPlan = ['free', 'plus_monthly', 'plus_annual'].includes(searchParams.get('plan') || '') ? searchParams.get('plan') : null;
  const nextPath = loginDestination(searchParams);
  const initialMode = searchParams.get('mode');
  // Valideras mot tillåtna AnalyticsSource-värden – aldrig fritext till analytics.
  const signupSource = parseAnalyticsSource(searchParams.get('source'));
  const authMode = readAuthMode(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const intl = isInternationalDomain();
  const [country, setCountry] = useState<CountryCode>(() => defaultCountryForRegion() as CountryCode);
  const [referralCode, setReferralCode] = useState(searchParams.get('ref') || '');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const captchaSiteKey = authCaptchaSiteKey();
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileFieldHandle>(null);
  const captchaMissing = !!captchaSiteKey && !captchaToken;
  const resetCaptcha = () => captchaRef.current?.reset();
  const [registrationNotice, setRegistrationNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [emailNotice, setEmailNotice] = useState('');
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function setAuthMode(mode: AuthMode) {
    setFormError('');
    setEmailNotice('');
    const params = new URLSearchParams(searchParams);
    params.set('mode', mode);
    setSearchParams(params);
  }

  const countryDefaults = useMemo(() => COUNTRIES[country], [country]);
  const normalizedPostalCode = useMemo(() => {
    const trimmed = postalCode.trim();
    return country === 'SE' ? trimmed.replace(/\s+/g, '') : trimmed;
  }, [postalCode, country]);

  const postalCheck = useMemo(() => {
    if (!intl) {
      return { ok: normalizedPostalCode.length === 0 || /^\d{5}$/.test(normalizedPostalCode) };
    }
    return validatePostalCode(postalCode, country);
  }, [postalCode, country, intl, normalizedPostalCode]);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      clearPendingAuthDestination();
      navigate(pendingAccountLink()?'/auth/connect':nextPath, { replace: true });
    } else if (!isAuthenticated) {
      rememberAuthDestination(nextPath);
    }
  }, [authLoading, isAuthenticated, navigate, nextPath]);

  // Trattmätning: besökaren har nått registreringsformuläret
  useEffect(() => {
    if (authMode === 'register') {
      trackEvent('Signup Form Viewed', { source: signupSource });
    }
  }, [authMode, signupSource]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setFormError('');
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password, captchaToken);
      if (!mounted.current) return;
      try {
        const pending = localStorage.getItem('pending_postal_code');
        if (pending?.trim()) {
          await api.updateCoopSettings({ postal_code: pending });
          localStorage.removeItem('pending_postal_code');
        }
      } catch {
        // Non-blocking legacy migration.
      }
      if (!mounted.current) return;
      clearPendingAuthDestination();
      navigate(pendingAccountLink()?'/auth/connect':nextPath, { replace: true });
    } catch (err) {
      if (mounted.current) setFormError(loginErrorMessage(err));
    } finally {
      resetCaptcha();
      if (mounted.current) setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setFormError('');
    if (!acceptedTerms) {
      setFormError('Du behöver godkänna användarvillkoren för att skapa konto.');
      return;
    }
    if (!postalCheck.ok) {
      setFormError('Postnumret matchar inte det valda landet.');
      return;
    }

    setLoading(true);
    try {
      const acceptedAt = new Date().toISOString();
      const meta = {
        country_code: countryDefaults.code,
        language_code: countryDefaults.language,
        locale: countryDefaults.locale,
        timezone: detectTimezone(countryDefaults.timezone),
        currency_code: countryDefaults.currency,
        measurement_system: countryDefaults.measurement,
        temperature_unit: countryDefaults.temperature,
        postal_code: normalizedPostalCode || null,
        terms_accepted_at: acceptedAt,
        terms_version: TERMS_VERSION,
        marketing_opt_in: marketingOptIn,
        marketing_opt_in_at: marketingOptIn ? acceptedAt : null,
        marketing_consent_source: marketingOptIn ? 'registration' : null,
      };

      trackEvent('Signup Started', { source: signupSource });
      const data = await register(email.trim().toLowerCase(), password, name.trim(), meta, captchaToken).catch((error) => {
        trackEvent('Signup Error', { source: signupSource, reason: 'request_failed' });
        throw error;
      });
      // Authoritative Signup: only after signUp created a real account (identities present).
      // Existing-email anti-enumeration responses have empty identities and are ignored.
      const { trackSignupIfNew } = await import('@/lib/analytics');
      trackSignupIfNew(data?.user, { source: signupSource });
      // A successful request is not necessarily a signed-in new account:
      // confirmation-required and anti-enumeration responses have no session.
      if (!data?.session) {
        if (!mounted.current) return;
        setPassword('');
        setRegistrationNotice('Kontrollera din inkorg. Om en bekräftelse behövs får du ett mejl med nästa steg. Har du redan ett konto kan du logga in eller välja ”Glömt lösenord?”.');
        setAuthMode('login');
        return;
      }
      if (referralCode.trim() && data?.user?.id) {
        try {
          const { error: referralError } = await supabase.rpc('process_referral', {
            _referral_code: normalizeReferralCode(referralCode.trim()),
            _new_user_id: data.user.id,
          });
          if (referralError) throw referralError;
          // Värvnings-attribution lyckades — mät konverteringen (Swarm M).
          const { trackEvent } = await import('@/lib/analytics');
          trackEvent('Referral Signup');
        } catch {
          // Referral is a bonus and may be retried after first login.
        }
      }

      if (normalizedPostalCode) {
        try { localStorage.setItem('pending_postal_code', normalizedPostalCode); } catch { /* ignore */ }
      }

      if (!mounted.current) return;
      toast({
        title: 'Konto skapat!',
        description: referralCode.trim()
          ? 'Du har sju dagars gratis Premium. Värvningsbonusen aktiveras när du börjar använda appen. 🥚'
          : 'Du har fått sju dagars gratis Premium! 🎉',
      });
      clearPendingAuthDestination();
      navigate(pendingAccountLink()?'/auth/connect':nextPath, { replace: true });
    } catch (err) {
      if (mounted.current) setFormError(err instanceof Error ? err.message : 'Kontot kunde inte skapas just nu. Försök igen.');
    } finally {
      resetCaptcha();
      if (mounted.current) setLoading(false);
    }
  };

  const handleEmailLink = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setFormError('');
    setEmailNotice('');
    if (!email.trim()) {
      setFormError('Fyll i din e-postadress.');
      return;
    }
    setLoading(true);
    try {
      const { error } = authMode === 'confirm'
        ? await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: 'https://honsgarden.se/auth/confirm', ...captchaOptions(captchaToken) } })
        : await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
          redirectTo: isNativePlatform() ? getNativeAuthRedirect(true) : `${window.location.origin}/reset-password`,
          ...captchaOptions(captchaToken),
        });
      if (error) throw error;
      if (!mounted.current) return;
      setEmailNotice(authMode === 'confirm'
        ? 'Kontrollera din inkorg och skräppost. Om adressen behöver bekräftas får du ett mejl med en ny länk.'
        : 'Kontrollera din inkorg och skräppost. Om adressen hör till ett konto får du ett mejl med en återställningslänk.');
    } catch (err) {
      const limited = !!err && typeof err === 'object' && 'status' in err && err.status === 429;
      if (mounted.current) setFormError(limited ? 'För många försök. Vänta en stund innan du begär en ny länk.' : 'Länken kunde inte skickas just nu. Kontrollera din anslutning och försök igen.');
    } finally {
      resetCaptcha();
      if (mounted.current) setLoading(false);
    }
  };

  return (
    <>
    {!ios && <LandingNavbar />}
    <main id="main-content" tabIndex={-1} className={ios
      ? 'min-h-dvh flex pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
      : 'min-h-dvh pt-16 flex'}>
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <img src={heroFarm} alt="Svensk hönsgård med höns i morgonljus" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-black/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
        {/* Svävande ägg för liv i bilden */}
        {['🥚', '🐔', '🥚'].map((emoji, i) => (
          <motion.span
            key={i}
            className="absolute text-3xl opacity-70 pointer-events-none"
            style={{ left: `${18 + i * 28}%`, top: `${16 + (i % 2) * 14}%` }}
            animate={{ y: [0, -14, 0], rotate: [0, i % 2 === 0 ? 6 : -6, 0] }}
            transition={{ duration: 5 + i, repeat: Infinity, ease: 'easeInOut', delay: i * 0.8 }}
          >
            {emoji}
          </motion.span>
        ))}
        <div className="relative z-10 flex flex-col justify-end p-12 pb-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
          >
            <h2 className="font-serif text-4xl text-white mb-3">Ha full koll på din hönsgård</h2>
            <p className="text-white/90 text-lg max-w-md mb-6">Logga ägg, håll ordning på flocken och följ ekonomin – enkelt och smidigt i en och samma app.</p>
            <div className="space-y-2.5 max-w-sm">
              {[
                { icon: Egg, text: 'Logga dagens ägg på under fem sekunder' },
                { icon: BarChart3, text: 'Se trender, streaks och din bästa höna' },
                { icon: Coins, text: 'Följ vad varje ägg kostar och ger' },
              ].map((f, i) => (
                <motion.div
                  key={f.text}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.35 + i * 0.12 }}
                  className="flex items-center gap-3 rounded-xl bg-white/95 backdrop-blur-sm border border-border/40 px-3.5 py-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <f.icon className="h-4 w-4 text-primary" />
                  </span>
                  <p className="text-sm text-foreground/90">{f.text}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 bg-background noise-bg relative overflow-hidden">
        {/* Mobil hero – mjuk gårdsbild som tonar ut i bakgrunden */}
        <div className="absolute inset-x-0 top-0 h-44 lg:hidden pointer-events-none">
          <img src={heroFarm} alt="" aria-hidden className="w-full h-full object-cover opacity-25" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/80 to-background" />
        </div>
        {/* Andande glöd bakom kortet */}
        <div className="absolute top-1/4 -right-20 w-72 h-72 rounded-full bg-primary/10 blur-3xl animate-pulse-soft pointer-events-none" />
        <div className="absolute bottom-1/4 -left-20 w-72 h-72 rounded-full bg-accent/10 blur-3xl animate-pulse-soft pointer-events-none" style={{ animationDelay: '1.5s' }} />

        <div className="w-full max-w-md relative z-10">
          <motion.div
            className="flex items-center gap-3 mb-10"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="relative">
              <motion.div
                className="absolute -inset-1.5 rounded-2xl bg-primary/25 blur-md"
                animate={{ opacity: [0.4, 0.8, 0.4] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              />
              <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center">
                <Egg className="h-6 w-6 text-primary" />
              </div>
            </div>
            <div>
              <p className="font-serif text-2xl text-foreground">Hönsgården</p>
            </div>
          </motion.div>

          {authMode === 'welcome' && (
            <div className="animate-fade-in space-y-6">
              <div>
                <h1 className="font-serif text-3xl text-foreground mb-2">Välkommen!</h1>
                <p className="text-muted-foreground">Håll koll på dina hönor, ägg och ekonomi – på ett enkelt sätt.</p>
              </div>
              {/* Snabba värdebevis – synligt redan innan konto */}
              <div className="space-y-2 lg:hidden">
                {[
                  { icon: Egg, text: 'Logga ägg på under fem sekunder' },
                  { icon: BarChart3, text: 'Trender, streaks & bästa hönan' },
                ].map((f) => (
                  <div key={f.text} className="flex items-center gap-2.5 text-sm text-muted-foreground">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <f.icon className="h-3.5 w-3.5 text-primary" />
                    </span>
                    {f.text}
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <Button onClick={() => setAuthMode('login')} className="w-full h-12 text-base font-medium relative overflow-hidden group shadow-sm">
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                  <span className="relative flex items-center">Logga in med e-post <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
                </Button>
                <Button variant="outline" onClick={() => setAuthMode('register')} className="w-full h-12 text-base font-medium border-primary/25 hover:border-primary/40 hover:bg-primary/5">
                  Skapa konto med e-post
                </Button>
              </div>
            </div>
          )}

          {authMode === 'login' && (
            <form onSubmit={handleLogin} className="animate-fade-in space-y-5">
              <div>
                <h1 className="font-serif text-3xl text-foreground mb-2">Logga in</h1>
              </div>
              <GoogleAuthButton mode="login" />
              <AppleAuthButton mode="login" captchaRequired={!!captchaSiteKey} captchaToken={captchaToken} onAttempt={resetCaptcha} />
              <AuthDivider />
              {selectedPlan && <p className="text-sm">Vald plan: {selectedPlan === 'plus_annual' ? 'Plus – År' : selectedPlan === 'plus_monthly' ? 'Plus – Månad' : 'Gratis'}. {selectedPlan !== 'free' && 'Nya konton får prova Plus i 7 dagar.'}</p>}
              {registrationNotice && <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">{registrationNotice}</p>}
              <div className="space-y-4">
                <div>
                  <Label htmlFor="email" className="text-muted-foreground">E-post</Label>
                  <div className="relative mt-1.5">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="email" type="email" autoComplete="email" placeholder="din@email.se" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10 h-12 rounded-xl" required />
                  </div>
                </div>
                <div>
                  <Label htmlFor="password" className="text-muted-foreground">Lösenord</Label>
                  <div className="relative mt-1.5">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10 h-12 rounded-xl" required />
                  </div>
                </div>
              </div>
              <TurnstileField ref={captchaRef} siteKey={captchaSiteKey} onToken={setCaptchaToken} />
              {formError && <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">{formError}</p>}
              <Button type="submit" className="w-full h-12 text-base font-medium relative overflow-hidden group shadow-sm" disabled={loading || captchaMissing}>
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                <span className="relative flex items-center">Logga in <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button type="button" className="min-h-11 text-primary hover:underline" onClick={() => setAuthMode('forgot')}>Glömt lösenord?</button>
                <button type="button" className="min-h-11 text-muted-foreground hover:text-foreground" onClick={() => setAuthMode('register')}>Skapa konto</button>
              </div>
              {(registrationNotice || formError.includes('Bekräfta din e-postadress')) && <Button type="button" variant="outline" className="w-full min-h-11" onClick={() => setAuthMode('confirm')}>Skicka nytt bekräftelsemejl</Button>}
            </form>
          )}

          {authMode === 'register' && (
            <form onSubmit={handleRegister} className="animate-fade-in space-y-5">
              <div>
                <h1 className="font-serif text-3xl text-foreground mb-2">Skapa konto</h1>
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-primary/10 border border-primary/20 px-3 py-2">
                  <Gift className="h-4 w-4 text-primary shrink-0" />
                  <p className="text-sm text-primary font-medium">Sju dagars Premium ingår gratis!</p>
                </div>
              </div>
              <GoogleAuthButton mode="register" />
              <AppleAuthButton mode="register" captchaRequired={!!captchaSiteKey} captchaToken={captchaToken} onAttempt={resetCaptcha} />
              <AuthDivider />
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name" className="text-muted-foreground">Namn</Label>
                  <div className="relative mt-1.5">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="name" type="text" autoComplete="name" placeholder="Ditt namn" value={name} onChange={(e) => setName(e.target.value)} className="pl-10 h-12 rounded-xl" minLength={2} maxLength={80} required />
                  </div>
                </div>
                <div>
                  <Label htmlFor="reg-email" className="text-muted-foreground">E-post</Label>
                  <div className="relative mt-1.5">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="reg-email" type="email" autoComplete="email" placeholder="din@email.se" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10 h-12 rounded-xl" required />
                  </div>
                </div>
                <div>
                  <Label htmlFor="reg-password" className="text-muted-foreground">Lösenord</Label>
                  <div className="relative mt-1.5">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="reg-password" type="password" autoComplete="new-password" placeholder="Minst 8 tecken" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10 h-12 rounded-xl" minLength={8} maxLength={128} required />
                  </div>
                </div>
                <div>
                  <Label htmlFor="referral" className="text-muted-foreground">Värvningskod (valfritt)</Label>
                  <div className="relative mt-1.5">
                    <Gift className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="referral" type="text" placeholder="T.ex. A1B2C3" value={referralCode} onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))} className="pl-10 h-12 rounded-xl uppercase" maxLength={6} />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Har du en kod från en vän? Bonus aktiveras när du börjar använda appen.</p>
                </div>
                {intl && (
                  <div>
                    <Label className="text-muted-foreground">Land / Country</Label>
                    <div className="mt-1.5"><CountrySelect value={country} onChange={setCountry} /></div>
                    <p className="text-[10px] text-muted-foreground mt-1">Landet sätter språk, valuta, tidszon och måttenheter. Du kan ändra inställningarna senare.</p>
                  </div>
                )}
                <div>
                  <Label htmlFor="postal" className="text-muted-foreground">Postnummer (valfritt)</Label>
                  <div className="relative mt-1.5">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="postal"
                      type="text"
                      autoComplete="postal-code"
                      placeholder={!intl ? '582 20' : country === 'US' ? '10001' : country === 'GB' ? 'SW1A 1AA' : country === 'CA' ? 'K1A 0B1' : country === 'NL' ? '1012 AB' : '582 20'}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.slice(0, 12))}
                      className="pl-10 h-12 rounded-xl"
                      maxLength={12}
                      aria-invalid={!postalCheck.ok}
                    />
                  </div>
                  {!postalCheck.ok && postalCode && (
                    <p className="text-[10px] text-destructive mt-1">Postnumret ser inte rätt ut{intl ? ` för ${countryDefaults.name_sv}` : ''}.</p>
                  )}
                </div>

                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="terms"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-1 rounded border-border"
                    required
                  />
                  <label htmlFor="terms" className="text-xs text-muted-foreground leading-relaxed">
                    Jag godkänner{' '}
                    <a href="/terms" target="_blank" rel="noreferrer" className="text-primary hover:underline">användarvillkoren</a>
                    {' '}och har läst{' '}
                    <a href="/integritet" target="_blank" rel="noreferrer" className="text-primary hover:underline">integritetspolicyn</a>.
                  </label>
                </div>

                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="marketing"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="mt-1 rounded border-border"
                  />
                  <label htmlFor="marketing" className="text-xs text-muted-foreground leading-relaxed">
                    Ja tack, skicka tips, nyheter och erbjudanden via e-post. Frivilligt och kan återkallas när som helst.
                  </label>
                </div>
              </div>
              <TurnstileField ref={captchaRef} siteKey={captchaSiteKey} onToken={setCaptchaToken} />
              {formError && <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">{formError}</p>}
              <Button type="submit" className="w-full h-12 text-base font-medium relative overflow-hidden group shadow-sm" disabled={loading || !acceptedTerms || captchaMissing}>
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                <span className="relative flex items-center">Skapa konto <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
              </Button>
              <button type="button" className="min-h-11 text-sm text-primary hover:underline" onClick={() => setAuthMode('login')}>Har du redan ett konto? Logga in</button>
            </form>
          )}

          {(authMode === 'forgot' || authMode === 'confirm') && (
            <form onSubmit={handleEmailLink} className="animate-fade-in space-y-5" aria-busy={loading}>
              <div>
                <h1 className="font-serif text-3xl text-foreground mb-2">{authMode === 'confirm' ? 'Bekräfta din e-post' : 'Återställ lösenord'}</h1>
              </div>
              <div>
                <Label htmlFor="forgot-email" className="text-muted-foreground">E-post</Label>
                <div className="relative mt-1.5">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="forgot-email" type="email" autoComplete="email" placeholder="din@email.se" value={email} onChange={(e) => { setEmail(e.target.value); setEmailNotice(''); }} className="pl-10 h-12 rounded-xl" required />
                </div>
              </div>
              <TurnstileField ref={captchaRef} siteKey={captchaSiteKey} onToken={setCaptchaToken} />
              {formError && <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">{formError}</p>}
              {emailNotice && <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">{emailNotice}</p>}
              <Button type="submit" className="w-full h-12 text-base font-medium" disabled={loading || captchaMissing}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                {loading ? 'Skickar…' : authMode === 'confirm' ? 'Skicka bekräftelselänk' : 'Skicka återställningslänk'}
              </Button>
              <button type="button" className="min-h-11 text-sm text-primary hover:underline" onClick={() => setAuthMode('login')}>← Till inloggningen</button>
            </form>
          )}
          {ios && (authMode === 'login' || authMode === 'welcome') && (
            <Link to="/demo" className="mt-4 flex min-h-11 items-center justify-center text-sm font-medium text-primary underline underline-offset-4">
              Prova med exempeldata
            </Link>
          )}
        </div>
      </div>
    </main>
    {!ios && <LandingFooter />}
    </>
  );
}

