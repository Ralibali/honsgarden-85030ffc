import { homeFaqs } from '@/data/homeFaqs';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { formatPlanPrice, PLANS } from '@/lib/entitlements';
import LandingHeroV3 from './LandingHeroV3';
import LandingGuides from './LandingGuides';

const monthly = formatPlanPrice(PLANS.plus_monthly);
const annually = formatPlanPrice(PLANS.plus_yearly);

const mainFeatures = [
  { title: 'Ägglogg', description: 'Registrera dagens plock och se hur värpningen förändras. Logga för hela flocken eller en enskild höna.', href: '/agglogg' },
  { title: 'Min flock', description: 'Samla namn, bilder, ras och anteckningar. Följ varje höna från första dagen i hönsgården.', href: '/app-for-honsagare' },
  { title: 'Dagens sysslor', description: 'Håll reda på vatten, foder och skötsel. Se vad som är gjort och vad som återstår.', href: '/honskalender' },
  { title: 'Agdas äggbod', description: 'Dela din säljlänk, ta emot bokningsförfrågningar och följ betalning och hämtning i samma översikt.', href: '/salja-agg' },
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

/** Shared by the live page and prerender, so the first HTML has the same product and links. */
export default function LandingHomeContent() {
  return <>
    <LandingHeroV3 />

    <section id="funktioner" className="section-block" aria-labelledby="home-features-title">
      <div className="yard-wrap">
        <div className="section-intro">
          <p className="section-eyebrow">Funktioner</p>
          <h2 id="home-features-title" className="section-heading">Det du behöver i hönsgården</h2>
        </div>
        <div className="feature-rows">
          {mainFeatures.map(({ title, description, href }, index) => <article key={href} className="feature-row">
            <div className="feature-row-heading">
              <span className="feature-number" aria-hidden="true">0{index + 1}</span>
              <h3 className="feature-title"><a href={href}>{title}</a></h3>
            </div>
            <div className="feature-row-copy">
              <p>{description}</p>
              <a href={href} className="yard-demo-link">Läs om {title === 'Agdas äggbod' ? title : title.toLocaleLowerCase('sv-SE')} <ArrowRight size={16} aria-hidden="true" /></a>
            </div>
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
        <div className="section-intro">
          <p className="section-eyebrow">Priser</p>
          <h2 id="home-prices-title" className="section-heading">Börja gratis. Välj Plus när du vill.</h2>
        </div>
        <div className="pricing-grid">
          <article className="price-card">
            <h3 className="price-name">Gratis</h3>
            <div className="price-value"><p className="price-amount">0 kr</p></div>
            <a href="/login?mode=register&plan=free" className="yard-button">Skapa konto gratis <ArrowRight size={16} aria-hidden="true" /></a>
            <ul className="price-list">{['Ägglogg och upp till 10 hönor', 'Hälsologg och dagbok', 'Grundstatistik'].map((feature) => <li key={feature}><Check size={18} aria-hidden="true" />{feature}</li>)}</ul>
          </article>
          <article className="price-card price-card--plus">
            <div className="price-header"><h3 className="price-name">Plus</h3><span className="price-tag">7 dagar utan kort</span></div>
            <div className="price-value">
              <p className="price-amount">{monthly}</p>
              <p className="price-note">eller <a href="/login?mode=register&plan=plus_annual&trial=7d" className="yard-demo-link" aria-label={'Välj Plus för ' + annually}>{annually}</a></p>
            </div>
            <a href="/login?mode=register&plan=plus_monthly&trial=7d" className="yard-button">Prova Plus i 7 dagar <ArrowRight size={16} aria-hidden="true" /></a>
            <ul className="price-list">{['Allt i Gratis och obegränsat antal hönor', 'Agda AI och avancerad statistik', 'Foder, ekonomi och rapporter'].map((feature) => <li key={feature}><Check size={18} aria-hidden="true" />{feature}</li>)}</ul>
          </article>
        </div>
        <p className="price-comparison">Efter provperioden väljer du Gratis eller Plus. <a href="/priser" className="yard-demo-link">Jämför allt som ingår <ArrowRight size={16} aria-hidden="true" /></a></p>
      </div>
    </section>

    <section id="vanliga-fragor" className="faq-section" aria-labelledby="home-faq-title">
      <div className="yard-wrap faq-layout">
        <h2 id="home-faq-title" className="section-heading">Vanliga frågor</h2>
        <div className="faq-list">{homeFaqs.map(({ q, a }) => <details className="faq-item" key={q}><summary className="faq-trigger">{q}<ChevronDown size={20} aria-hidden="true" /></summary><p className="faq-answer">{a}</p></details>)}</div>
      </div>
    </section>

    <LandingGuides />
  </>;
}
