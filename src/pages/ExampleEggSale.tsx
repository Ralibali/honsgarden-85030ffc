import { useState } from 'react';
import { ArrowRight, CheckCircle2, MapPin } from 'lucide-react';
import LandingNavbar from '@/components/LandingNavbar';
import LandingFooter from '@/components/LandingFooter';
import { Button } from '@/components/ui/button';
import { useSeo } from '@/hooks/useSeo';
import './public-egg-sale.css';

/** A separate, local-only demo: no seller, contact details, payment or booking API. */
export default function ExampleEggSale() {
  const [packs, setPacks] = useState(1);
  const [previewed, setPreviewed] = useState(false);
  useSeo({
    title: 'Exempel på säljsida – Bergs ägg | Hönsgården',
    description: 'Se hur en säljlänk i Agdas äggbod fungerar. Prova antal och bokningsöversikt med exempeldata utan att något skickas eller sparas.',
    path: '/s/bergs-agg',
    noindex: true,
  });

  return (
    <>
      <LandingNavbar />
      <main id="main-content" className="egg-sale-page egg-sale-demo">
        <div className="egg-sale-shell">
          <aside className="egg-sale-demo-notice" aria-label="Om exemplet">
            <strong>Demo · En påhittad säljsida</strong>
            <p>Prova bokningsöversikten. Ingen beställning, betalning eller kontakt med en säljare sker.</p>
          </aside>
          <div className="egg-sale-layout">
            <section className="egg-sale-story" aria-label="Exempelsida för Bergs ägg">
              <div className="egg-sale-cover"><img src="/blog-images/eggs-basket.jpg" alt="En korg med bruna, vita och ljusblå ägg – exempelbild" width="800" height="530" loading="eager" decoding="async" /></div>
              <div className="egg-sale-story-body">
                <p className="egg-sale-eyebrow"><MapPin size={14} aria-hidden="true" /> Berg, Ljungsbro · Exempel</p>
                <h1>Bergs ägg</h1>
                <p className="egg-sale-description">Färska ägg från vår lilla hönsgård. Här kan du se hur köparen väljer antal och får en översikt inför bokningen.</p>
                <div className="egg-sale-price-strip">
                  <div><strong>60 kr</strong><span>12 ägg per karta</span></div>
                  <p className="egg-sale-stock"><span aria-hidden="true" /> 6 kartor i exemplet</p>
                </div>
                <div className="egg-sale-pickup"><MapPin size={19} aria-hidden="true" /><div><h2>Hämtning</h2><p>Efter överenskommelse</p><p className="egg-sale-secondary">På din egen säljsida visar du plats och hämtningstider här.</p></div></div>
              </div>
            </section>
            <section className="egg-sale-order" aria-labelledby="example-booking-title">
              <p className="egg-sale-eyebrow">Bokningsöversikt · Exempel</p>
              <h2 id="example-booking-title">Prova en bokning</h2>
              <form className="egg-sale-form" onSubmit={event => { event.preventDefault(); setPreviewed(true); }}>
                <div className="egg-sale-field">
                  <label htmlFor="example-packs">Antal kartor med 12 ägg</label>
                  <select id="example-packs" value={packs} onChange={event => { setPacks(Number(event.target.value)); setPreviewed(false); }}>
                    {[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count} {count === 1 ? 'karta' : 'kartor'} – {count * 60} kr</option>)}
                  </select>
                </div>
                <div className="egg-sale-price-strip"><span>{packs * 12} ägg totalt</span><strong>{packs * 60} kr</strong></div>
                <Button type="submit" className="egg-sale-primary egg-sale-submit">Visa bokningsexempel <ArrowRight size={17} aria-hidden="true" /></Button>
                <p className="egg-sale-form-note">Inga kontaktuppgifter behövs för att prova.</p>
              </form>
              {previewed && <div role="status" className="egg-sale-success"><CheckCircle2 size={21} aria-hidden="true" /><div><strong>Så kan bokningen se ut</strong><p>{packs} {packs === 1 ? 'karta' : 'kartor'}, {packs * 12} ägg, totalt {packs * 60} kr.</p><p>I en riktig säljsida lämnar köparen sina kontaktuppgifter och säljaren får en bokningsförfrågan.</p><p>Inget har skickats eller sparats.</p></div></div>}
              <div className="egg-sale-example-cta">
                <h2>För dig som säljer ägg</h2>
                <p>Skapa en säljsida med foto, pris och hämtning. Dela sedan länken med dina köpare.</p>
                <Button asChild variant="outline" className="w-full h-auto min-h-12 whitespace-normal"><a href="/login?mode=register">Skapa din egen säljsida <ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" /></a></Button>
                <a className="egg-sale-inline-link" href="/salja-agg">Läs mer om Agdas äggbod <ArrowRight size={15} aria-hidden="true" /></a>
              </div>
            </section>
          </div>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
