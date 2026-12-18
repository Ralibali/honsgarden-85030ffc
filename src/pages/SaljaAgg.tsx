import React, { lazy, Suspense } from 'react';
import { useSeo } from '@/hooks/useSeo';
import LandingNavbar from '@/components/LandingNavbar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  ArrowRight,
  Check,
  Egg,
  Smartphone,
  ShieldCheck,
  Star,
  ShoppingBag,
  CalendarClock,
  CreditCard,
  MapPin,
  Megaphone,
  TrendingUp,
  Lock,
  Heart,
  Zap,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ORTER } from '@/data/saljaAggOrter';
import { ContentSources } from '@/components/content/ContentSources';
import { LastReviewed } from '@/components/content/ContentTrust';

import { EGG_SALE_REVIEWED, EGG_SALE_SOURCE, EGG_SALE_SOURCES } from '@/data/eggSaleContentSources';

const LandingFooter = lazy(() => import('@/components/LandingFooter'));
const StickyMobileCTA = lazy(() => import('@/components/StickyMobileCTA'));
const AiPitchGenerator = lazy(() => import('@/components/landing/AiPitchGenerator'));

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.5, delay, ease: 'easeOut' as const },
});

const heroBullets = [
  'Egen säljsida med bild, pris och hämtinfo',
  'Bokningar samlade i Agdas äggbod',
  'Swish direkt mellan köpare och säljare',
];

const stepGuide = [
  {
    icon: ShoppingBag,
    title: '1. Skapa din säljsida',
    body: 'Lägg till bild, pris per förpackning, hämtadress och beskrivning. Du får en delbar länk – t.ex. honsgarden.se/s/din-gard.',
  },
  {
    icon: Megaphone,
    title: '2. Dela länken där dina kunder finns',
    body: 'På Facebook-grupper, hyllan i butiken, Blocket eller direkt till stamkunder via SMS. Du behöver ingen egen hemsida.',
  },
  {
    icon: CalendarClock,
    title: '3. Ta emot bokningar',
    body: 'I Agdas äggbod ser du köparens kontaktuppgifter, antal förpackningar och önskad hämtning. Följ upp bokningen där.',
  },
  {
    icon: CreditCard,
    title: '4. Hantera Swish, lager och kundlista',
    body: 'Kontrollera att betalningen kommit in och markera bokningen som betald. Markera hämtat när äggen lämnats ut, eller avbryt en avbokad order.',
  },
];

const features = [
  { icon: Smartphone, title: 'Mobilvänlig säljsida', desc: 'Snyggt och snabbt på mobilen där dina kunder är.' },
  { icon: MapPin, title: 'Hämtinformation och karta', desc: 'Visa adress och hämttider tydligt så slipper du frågor.' },
  { icon: ShieldCheck, title: 'Trygg för köparen', desc: 'Recensioner, väntelista och tydlig info om dig som säljare.' },
  { icon: TrendingUp, title: 'Statistik på försäljningen', desc: 'Se intäkter, antal sålda förpackningar och stamkunder.' },
  { icon: Star, title: 'Recensioner från kunder', desc: 'Stamkunder kan lämna omdömen som syns på säljsidan.' },
  { icon: Egg, title: 'Auto-lager från äggloggen', desc: 'Loggar du ägg i Hönsgården kan lagret räknas automatiskt.' },
];

const faq = [
  {
    q: 'Är det gratis att sälja ägg via Hönsgården?',
    a: 'Du kan skapa en säljsida och ta emot bokningar gratis. Hönsgården tar ingen provision på äggförsäljningen. Köparen betalar direkt till dig; villkoren för ditt Swish-avtal bestäms av din bank.',
  },
  {
    q: 'Hur fungerar äggförsäljning med Swish?',
    a: 'Köparen bokar förpackningar på säljsidan och betalar till ditt Swish-nummer enligt er överenskommelse. Kontrollera i din bank eller Swish att pengarna kommit in innan du markerar bokningen som betald.',
  },
  {
    q: 'Vad är Agdas äggbod?',
    a: 'Agdas äggbod är försäljningsdelen i Hönsgården. Där skapar du din säljsida, ändrar lager och följer bokningar, betalningar och hämtningar.',
  },
  {
    q: 'Behöver jag F-skatt eller företag för att sälja ägg?',
    a: 'Det beror på hur verksamheten bedrivs. Hobby och näringsverksamhet skiljs inte åt av en fast inkomstgräns; bland annat vinstsyfte, självständighet och varaktighet ingår i bedömningen. Ett överskott från hobbyverksamhet ska deklareras. Kontrollera med Skatteverket vad som gäller för din försäljning.',
    sources: [EGG_SALE_SOURCE.tax],
  },
  {
    q: 'Vilka regler gäller när jag säljer ägg?',
    a: 'Platsen där du håller hönsen ska registreras hos Jordbruksverket, även om du bara har några höns. Kontrollera separat om livsmedelsverksamheten ska registreras hos länsstyrelsen. Försäljningsväg och omfattning påverkar kraven på märkning och hantering. Hönsägg till butik eller restaurang ska som huvudregel gå via ett godkänt äggpackeri.',
    sources: [EGG_SALE_SOURCE.registration, EGG_SALE_SOURCE.sales],
  },
  {
    q: 'Hur sätter jag pris på ägg från egna höns?',
    a: 'Räkna på egna kostnader för bland annat foder, strö och förpackningar. Ange hur många ägg som ingår och jämför verkliga erbjudanden med samma antal. En foderkalkyl visar en del av kostnaden, inte hela lönsamheten.',
  },
  {
    q: 'Hur hittar jag köpare lokalt?',
    a: 'Dela länken till säljsidan med grannar, på anslagstavlor eller i lokala grupper där annonser är tillåtna. Skriv vad som finns att boka och hur hämtning fungerar.',
  },
  {
    q: 'Vad händer om jag inte har ägg en vecka?',
    a: 'Uppdatera det tillgängliga lagret eller pausa annonsen. Gå igenom redan mottagna bokningar och kontakta berörda köpare om en överenskommen hämtning behöver ändras.',
  },
];

const jsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Sälj ägg lokalt – skapa din egen säljsida med Hönsgården',
    description:
      'Skapa en säljsida för ägg från egna höns. Visa pris, lager och hämtinfo, ta emot bokningar och följ betalning och hämtning i Agdas äggbod.',
    url: 'https://honsgarden.se/salja-agg',
    inLanguage: 'sv-SE',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  },
  {
    '@context': 'https://schema.org',
    '@type': 'Service',
    serviceType: 'Säljverktyg för hobbyhönsägare',
    provider: { '@type': 'Organization', name: 'Hönsgården', url: 'https://honsgarden.se' },
    areaServed: { '@type': 'Country', name: 'Sverige' },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'SEK', description: 'Gratis säljmodul för ägg' },
  },
];

export default function SaljaAgg() {
  useSeo({
    title: 'Sälja ägg lokalt med Swish – gratis säljsida | Hönsgården',
    description:
      'Skapa en säljsida för ägg från egna höns. Visa pris, lager och hämtinfo, ta emot bokningar och följ betalning och hämtning i Agdas äggbod.',
    path: '/salja-agg',
    ogType: 'website',
    ogImage: 'https://honsgarden.se/og-image.jpg',
    ogImageAlt: 'Sälja ägg lokalt med Swish – gratis säljsida från Hönsgården',
    jsonLd,
  });

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <LandingNavbar />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* HERO */}
        <section className="relative pt-12 pb-20 sm:pt-20 sm:pb-28 overflow-hidden noise-bg">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.06] via-warning/[0.04] to-transparent pointer-events-none" />
          <div className="container max-w-6xl mx-auto px-5 sm:px-6 relative">
            <div className="grid md:grid-cols-2 gap-10 md:gap-14 items-center">
              <motion.div {...fadeUp()}>
                <Badge className="mb-5 bg-primary/10 text-primary border-primary/20 hover:bg-primary/15">
                  Sälj ägg lokalt – helt gratis
                </Badge>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl text-foreground leading-[1.05] mb-5">
                  Sälj ägg från dina höns – <span className="text-primary">utan krångel</span>
                </h1>
                <p className="text-base sm:text-lg text-muted-foreground mb-7 leading-relaxed max-w-lg">
                  Visa vad du har att sälja, ta emot bokningar och följ betalning och hämtning i Agdas äggbod.
                </p>


                <ul className="space-y-2.5 mb-8">
                  {heroBullets.map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-sm sm:text-base text-foreground">
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      {b}
                    </li>
                  ))}
                </ul>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    asChild
                    size="lg"
                    className="h-12 px-8 text-base gap-2 shadow-[0_8px_30px_hsl(var(--primary)/0.3)]"
                  >
                    <a href="/login?mode=register">
                      Skapa gratis säljsida <ArrowRight className="h-4 w-4" />
                    </a>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="h-12 px-8 text-base">
                    <a href="#hur-det-funkar">Se hur det funkar</a>
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-4">
                  Gratis säljsida · Ingen provision till Hönsgården
                </p>
              </motion.div>

              <motion.div {...fadeUp(0.15)} className="relative hidden md:block">
                <div className="absolute -top-6 -left-6 w-32 h-32 bg-warning/20 rounded-full blur-3xl" />
                <div className="absolute -bottom-6 -right-6 w-40 h-40 bg-primary/20 rounded-full blur-3xl" />
                <Card className="relative shadow-2xl border-border/40 rounded-3xl overflow-hidden">
                  <CardContent className="p-0">
                    <div className="bg-gradient-to-br from-primary/15 to-warning/15 p-6 border-b border-border/40">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Exempel på säljsida</p>
                      <p className="font-serif text-xl text-foreground">Exempelgårdens ägg</p>
                      <p className="text-xs text-muted-foreground">Värmland · 6 förpackningar i lager</p>
                    </div>
                    <div className="p-6 space-y-4">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Pris per förpackning</span>
                        <span className="font-semibold text-foreground">45 kr</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Antal förpackningar</span>
                        <span className="font-semibold text-foreground">2 st</span>
                      </div>
                      <div className="border-t border-border/40 pt-4 flex items-center justify-between">
                        <span className="font-semibold text-foreground">Totalt</span>
                        <span className="font-serif text-2xl text-primary">90 kr</span>
                      </div>
                      <Button asChild className="w-full h-11 gap-2">
                        <Link to="/s/bergs-agg">Öppna exempelsidan</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            </div>
          </div>
        </section>

        {/* SÄLJSIDANS FUNKTIONER */}
        <section className="py-10 sm:py-14 bg-muted/30 border-y border-border/40">
          <div className="container max-w-5xl mx-auto px-5 sm:px-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 text-center">
              {[
                { value: 'Egen länk', label: 'att dela med köpare' },
                { value: 'Bokningar', label: 'samlade på ett ställe' },
                { value: 'Swish', label: 'direkt till dig' },
                { value: 'Lager', label: 'som du kan följa' },
              ].map((s) => (
                <div key={s.label}>
                  <p className="font-serif text-2xl sm:text-3xl text-primary mb-1">{s.value}</p>
                  <p className="text-xs sm:text-sm text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* HUR DET FUNKAR */}
        <section id="hur-det-funkar" className="py-16 sm:py-24">
          <div className="container max-w-5xl mx-auto px-5 sm:px-6">
            <motion.div {...fadeUp()} className="text-center mb-12">
              <Badge className="mb-3 bg-warning/10 text-warning-foreground border-warning/20">Så funkar det</Badge>
              <h2 className="font-serif text-3xl sm:text-4xl text-foreground mb-3">
                Från säljsida till hämtade ägg
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Lägg upp ditt erbjudande och följ varje bokning från förfrågan till hämtning.
              </p>
            </motion.div>

            <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
              {stepGuide.map((step, i) => (
                <motion.div key={step.title} {...fadeUp(i * 0.05)}>
                  <Card className="h-full border-border/50 hover:border-primary/30 transition-colors rounded-2xl">
                    <CardContent className="p-6 sm:p-7">
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                        <step.icon className="h-6 w-6 text-primary" />
                      </div>
                      <h3 className="font-serif text-xl text-foreground mb-2">{step.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* TROVÄRDIGHET */}
        <section className="py-14 sm:py-16">
          <div className="container max-w-5xl mx-auto px-5 sm:px-6">
            <motion.div
              {...fadeUp()}
              className="rounded-3xl bg-gradient-to-br from-primary/[0.06] via-background to-warning/[0.04] border border-border/50 p-6 sm:p-10"
            >
              <div className="grid sm:grid-cols-3 gap-6 sm:gap-4 mb-8">
                {[
                  { value: 'Gratis', label: 'Att skapa säljsida och ta emot bokningar' },
                  { value: 'Du väljer', label: 'Pris, lager och tider för hämtning' },
                  { value: 'Swish', label: 'Köparen betalar direkt till dig' },
                ].map((s) => (
                  <div key={s.label} className="text-center">
                    <p className="font-serif text-3xl sm:text-4xl text-primary mb-1">{s.value}</p>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-tight">{s.label}</p>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3 sm:gap-4 max-w-3xl mx-auto">
                {[
                  { icon: Lock, text: 'Bokningarna samlas i ditt konto i Hönsgården.' },
                  { icon: ShieldCheck, text: 'Hönsgården tar ingen provision på äggförsäljningen.' },
                  { icon: Heart, text: 'Säljsida och bokningsinformation på svenska.' },
                  { icon: Zap, text: 'Du kan pausa annonsen när du inte har ägg att sälja.' },
                ].map((t) => (
                  <div key={t.text} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                      <t.icon className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">{t.text}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* AI PITCH GENERATOR */}
        {!import.meta.env.SSR && (
          <Suspense fallback={<div className="h-96" />}>
            <AiPitchGenerator />
          </Suspense>
        )}

        {/* FEATURES */}
        <section className="py-16 sm:py-24 bg-muted/30 border-y border-border/40">
          <div className="container max-w-6xl mx-auto px-5 sm:px-6">
            <motion.div {...fadeUp()} className="text-center mb-12">
              <h2 className="font-serif text-3xl sm:text-4xl text-foreground mb-3">
                Allt du behöver för att sälja ägg lokalt
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Mer än bara en betalning – ett komplett verktyg för hobbyhönsägare i Sverige.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {features.map((f, i) => (
                <motion.div key={f.title} {...fadeUp(i * 0.04)}>
                  <Card className="h-full bg-card/80 backdrop-blur border-border/50 rounded-2xl">
                    <CardContent className="p-6">
                      <f.icon className="h-7 w-7 text-primary mb-3" />
                      <h3 className="font-serif text-lg text-foreground mb-1.5">{f.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* LOKALA SIDOR */}
        <section className="py-14 sm:py-20 bg-muted/20 border-y border-border/40">
          <div className="container max-w-5xl mx-auto px-5 sm:px-6">
            <motion.div {...fadeUp()} className="text-center mb-8">
              <Badge className="mb-3 bg-primary/10 text-primary border-primary/20">Lokalt nära dig</Badge>
              <h2 className="font-serif text-3xl sm:text-4xl text-foreground mb-3">
                Säljer du ägg i din ort?
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Vi har dedikerade säljsidor för fler än 100 svenska orter. Hitta din kommun nedan eller
                gå direkt till registreringen.
              </p>
            </motion.div>
            <motion.div {...fadeUp(0.05)} className="flex flex-wrap justify-center gap-2 max-w-3xl mx-auto">
              {[
                'stockholm','goteborg','malmo','uppsala','linkoping','orebro','vasteras',
                'jonkoping','norrkoping','helsingborg','umea','lund','karlstad','gavle',
                'sundsvall','vaxjo','halmstad','boras','eskilstuna','kalmar',
              ].map((slug) => {
                const ort = ORTER.find((o) => o.slug === slug);
                if (!ort) return null;
                return (
                  <Link
                    key={slug}
                    to={`/salja-agg/${slug}`}
                    className="inline-flex items-center gap-1.5 text-sm rounded-full border border-border/60 bg-background hover:border-primary/40 hover:text-primary px-3.5 py-1.5 transition-colors"
                  >
                    <MapPin className="h-3.5 w-3.5" /> {ort.name}
                  </Link>
                );
              })}
            </motion.div>
            <p className="text-center text-xs text-muted-foreground mt-6">
              Är din ort inte med? Det funkar lika bra ändå – skapa kontot så syns du på lokala sökningar i din kommun.
            </p>
            <div className="mt-6 flex justify-center">
              <Link
                to="/karta"
                className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-medium hover:opacity-90 transition"
              >
                <MapPin className="h-4 w-4" /> Se alla säljare på kartan
              </Link>
            </div>
          </div>
        </section>

        {/* VÄGLEDNING FÖR SÄLJAREN */}
        <section className="py-16 sm:py-20 bg-muted/30 border-y border-border/40">
          <div className="container max-w-3xl mx-auto px-5 sm:px-6 prose prose-stone max-w-none">
            <motion.div {...fadeUp()}>
              <h2 className="font-serif text-3xl text-foreground mb-5">
                Planera din äggförsäljning
              </h2>
              <p className="text-foreground/85 leading-relaxed mb-4">
                Utgå från det överskott du faktiskt har och hur ofta du kan lämna ut ägg. Ange antal ägg
                per förpackning, pris och hämtinformation på säljsidan. Hönsgården samlar bokningarna;
                du ansvarar för produktionen, försäljningen och att uppgifterna stämmer.
              </p>
              <h3 className="font-serif text-2xl text-foreground mt-8 mb-3">Registrering och försäljningsväg</h3>
              <p className="text-foreground/85 leading-relaxed mb-4">
                Registrera platsen där du håller hönsen hos Jordbruksverket. Ta också reda på om din
                livsmedelsverksamhet ska registreras hos länsstyrelsen och vilka krav på hygien,
                dokumentation och märkning som gäller. Direktförsäljning till konsument och försäljning
                till butik eller restaurang följer olika regler. Se myndighetslänkarna under vanliga frågor
                innan du väljer försäljningsväg.
              </p>
              <h3 className="font-serif text-2xl text-foreground mt-8 mb-3">Pris på ägg från egna höns</h3>
              <p className="text-foreground/85 leading-relaxed mb-4">
                Räkna på dina kostnader för foder, strö, förpackningar och annat som hör till försäljningen.
                Jämför erbjudanden med samma antal ägg och var tydlig med innehållet i din förpackning.
                Spara underlag för intäkter och utgifter; även överskott från hobbyverksamhet ska deklareras.
              </p>
              <h3 className="font-serif text-2xl text-foreground mt-8 mb-3">Marknadsföring – var hittar man köpare?</h3>
              <p className="text-foreground/85 leading-relaxed mb-4">
                Du kan dela säljsidan på platser där lokal annonsering är tillåten, till exempel:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-foreground/85 mb-4">
                <li>Lokala Facebook-grupper ("Sälja & köpa i [orten]")</li>
                <li>Anslag i butiker, bygdegårdar eller på arbetsplatsen</li>
                <li>Skylt vid vägen eller framför grinden</li>
                <li>Word of mouth från grannar och stamkunder</li>
              </ul>
              <p className="text-foreground/85 leading-relaxed">
                Länka till säljsidan så att köparen kan läsa aktuell hämtinformation och skicka sin bokning.
              </p>
            </motion.div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-16 sm:py-24">
          <div className="container max-w-3xl mx-auto px-5 sm:px-6">
            <motion.h2 {...fadeUp()} className="font-serif text-3xl sm:text-4xl text-foreground text-center mb-10">
              Vanliga frågor
            </motion.h2>
            <div className="space-y-3">
              {faq.map((f, i) => (
                <motion.div key={f.q} {...fadeUp(i * 0.03)}>
                  <Card className="border-border/50 rounded-2xl">
                    <CardContent className="p-5 sm:p-6">
                      <h3 className="font-serif text-lg text-foreground mb-2">{f.q}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{f.a}</p>
                      {f.sources && <ul className="mt-3 space-y-1 text-sm">
                        {f.sources.map((source) => <li key={source.href}>
                          <a href={source.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                            {source.publisher}: {source.label}
                          </a>
                        </li>)}
                      </ul>}
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
            <div className="mt-8 space-y-3">
              <ContentSources sources={EGG_SALE_SOURCES} heading="Källor och myndighetsinformation" />
              <LastReviewed date={EGG_SALE_REVIEWED} />
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="py-16 sm:py-24">
          <div className="container max-w-3xl mx-auto px-5 sm:px-6">
            <motion.div
              {...fadeUp()}
              className="rounded-3xl bg-gradient-to-br from-primary/10 via-warning/5 to-accent/5 border border-primary/15 p-8 sm:p-12 text-center"
            >
              <div className="text-5xl mb-4">🥚</div>
              <h2 className="font-serif text-2xl sm:text-4xl text-foreground mb-3">
                Redo att sälja dina första ägg?
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground max-w-md mx-auto mb-6 leading-relaxed">
                Skapa ett konto och lägg till pris, lager och hämtinformation. Dela sedan länken med dina köpare.
              </p>
              <Button
                asChild
                size="lg"
                className="h-14 px-10 text-lg gap-2 shadow-[0_8px_30px_hsl(var(--primary)/0.4)] hover:scale-[1.02] transition-transform"
              >
                <a href="/login?mode=register">
                  Skapa gratis säljsida <ArrowRight className="h-5 w-5" />
                </a>
              </Button>
              <p className="text-xs text-muted-foreground mt-4">
                Gratis säljsida · Ingen provision till Hönsgården · Swish direkt till dig
              </p>
            </motion.div>
          </div>
        </section>
      </main>

      {!import.meta.env.SSR && (
        <Suspense fallback={null}>
          <LandingFooter />
          <StickyMobileCTA />
        </Suspense>
      )}
    </div>
  );
}
