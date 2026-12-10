import { homeFaqs } from '@/data/homeFaqs';
import { ArrowRight, Bird, CalendarDays, Check, ChevronDown, Egg, ShoppingBasket } from 'lucide-react';
import { formatPlanPrice, PLANS } from '@/lib/entitlements';
import LandingHeroV3 from './LandingHeroV3';
import LandingGuides from './LandingGuides';

const monthly = formatPlanPrice(PLANS.plus_monthly);
const annually = formatPlanPrice(PLANS.plus_yearly);

const mainFeatures = [
  { title: 'Ägglogg', description: 'Registrera dagens plock och se hur värpningen förändras. Logga för hela flocken eller en enskild höna.', href: '/agglogg', icon: Egg },
  { title: 'Min flock', description: 'Samla namn, bilder, ras och anteckningar. Följ varje höna från första dagen i hönsgården.', href: '/app-for-honsagare', icon: Bird },
  { title: 'Dagens sysslor', description: 'Håll reda på vatten, foder och skötsel. Se vad som är gjort och vad som återstår.', href: '/honskalender', icon: CalendarDays },
  { title: 'Agdas äggbod', description: 'Dela din säljlänk, ta emot bokningsförfrågningar och följ betalning och hämtning i samma översikt.', href: '/salja-agg', icon: ShoppingBasket },
];

const moreFeatures = [
  { href: '/foderkostnad-hons', label: 'Foder och ekonomi' },
  { href: '/funktioner/statistik', label: 'Statistik och insikter' },
  { href: '/klackningskalender', label: 'Kläckningskalender' },
  { href: '/funktioner/vader', label: 'Väder och påverkan' },
  { href: '/funktioner/agda-ai', label: 'Agda AI' },
  { href: '/funktioner/community', label: 'Community' },
  { href: '/funktioner/rapporter', label: 'Rapporter och export' },
  { href: '/verktyg/aggkalkylator', label: 'Äggkalkylator' },
  { href: '/marknad', label: 'Marknad' },
];

function trackRegister() {
  void import('@/lib/analytics').then(({ trackEvent }) => trackEvent('CTA Register Clicked', { source: 'landing_final_cta' }));
}

/** Shared by the live page and prerender, so the first HTML has the same product and links. */
export default function LandingHomeContent() {
  return <>
    <LandingHeroV3 />

    <section id="funktioner" className="section-block" aria-labelledby="home-features-title">
      <div className="yard-wrap">
        <h2 id="home-features-title" className="section-heading">Det du behöver i hönsgården</h2>
        <div className="features-cards">
          {mainFeatures.map(({ title, description, href, icon: Icon }) => <article key={href} className="feature-card">
            <Icon size={24} aria-hidden="true" />
            <h3 className="feature-card-title"><a href={href}>{title}</a></h3>
            <p className="feature-card-copy">{description}</p>
            <a href={href} className="yard-demo-link" aria-label={'Läs om ' + title.toLocaleLowerCase('sv-SE')}>Läs mer <ArrowRight size={16} aria-hidden="true" /></a>
          </article>)}
        </div>
        <details className="feature-more">
          <summary>Fler funktioner och verktyg <ChevronDown size={18} aria-hidden="true" /></summary>
          <ul className="home-links">{moreFeatures.map(({ href, label }) => <li key={href}><a href={href}>{label} <ArrowRight size={15} aria-hidden="true" /></a></li>)}</ul>
        </details>
      </div>
    </section>

    <section id="priser" className="pricing-section" aria-labelledby="home-prices-title">
      <div className="yard-wrap">
        <h2 id="home-prices-title" className="section-heading">Börja gratis. Välj Plus när du vill.</h2>
        <div className="pricing-grid">
          <article className="price-card">
            <h3 className="price-name">Gratis</h3>
            <p className="price-amount">0 kr</p>
            <ul className="price-list">{['Ägglogg och upp till 10 hönor', 'Hälsologg och dagbok', 'Grundstatistik'].map((feature) => <li key={feature}><Check size={18} aria-hidden="true" />{feature}</li>)}</ul>
            <a href="/login?mode=register&plan=free" className="yard-button yard-button--outline">Skapa konto gratis <ArrowRight size={16} aria-hidden="true" /></a>
          </article>
          <article className="price-card price-card--plus">
            <div className="price-header"><h3 className="price-name">Plus</h3><span className="price-tag">7 dagar utan kort</span></div>
            <p className="price-amount">{monthly}</p>
            <p className="price-note">eller <a href="/login?mode=register&plan=plus_annual&trial=7d" className="yard-demo-link" aria-label={'Välj Plus för ' + annually}>{annually}</a></p>
            <ul className="price-list">{['Allt i Gratis och obegränsat antal hönor', 'Agda AI och avancerad statistik', 'Foder, ekonomi och rapporter'].map((feature) => <li key={feature}><Check size={18} aria-hidden="true" />{feature}</li>)}</ul>
            <a href="/login?mode=register&plan=plus_monthly&trial=7d" className="yard-button">Prova Plus i 7 dagar <ArrowRight size={16} aria-hidden="true" /></a>
          </article>
        </div>
        <p className="price-note mt-5">Efter provperioden väljer du Gratis eller Plus. <a href="/priser" className="yard-demo-link">Jämför allt som ingår <ArrowRight size={16} aria-hidden="true" /></a></p>
      </div>
    </section>

    <section id="vanliga-fragor" className="faq-section" aria-labelledby="home-faq-title">
      <div className="yard-wrap">
        <h2 id="home-faq-title" className="section-heading">Vanliga frågor</h2>
        <div className="faq-list">{homeFaqs.map(({ q, a }) => <details className="faq-item" key={q}><summary className="faq-trigger">{q}<ChevronDown size={20} aria-hidden="true" /></summary><p className="faq-answer">{a}</p></details>)}</div>
      </div>
    </section>

    <LandingGuides />

    <section className="closing-wrap" aria-labelledby="home-start-title">
      <div className="closing-card">
        <h2 id="home-start-title" className="closing-heading">Dags för din egen hönsgård?</h2>
        <p className="closing-copy">Börja med dagens ägg. Flocken, sysslorna och resten finns där när du behöver dem.</p>
        <a href="/login?mode=register&source=landing_final_cta" onClick={trackRegister} className="yard-button">Skapa min hönsgård <ArrowRight size={18} aria-hidden="true" /></a>
      </div>
    </section>
  </>;
}
