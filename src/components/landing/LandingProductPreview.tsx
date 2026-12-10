import { useRef, useState } from 'react';
import { ArrowRight, Check, Minus, Plus, RotateCcw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { trackEvent, type AnalyticsDemoFeature } from '@/lib/analytics';

const hens = [
  { name: 'Blanka', breed: 'Leghorn', shell: 'Vita ägg', note: 'Först framme när det är dags för mat.' },
  { name: 'Agda', breed: 'Isbrun', shell: 'Bruna ägg', note: 'Favoritplatsen är under äppelträdet.' },
  { name: 'Doris', breed: 'Maran', shell: 'Mörkbruna ägg', note: 'Flyttade in på Lillgården i våras.' },
  { name: 'Greta', breed: 'Sussex', shell: 'Ljusbruna ägg', note: 'Håller gärna ihop med Blanka.' },
  { name: 'Sigrid', breed: 'Dvärgkochin', shell: 'Små, ljusa ägg', note: 'Lugn och nyfiken när någon kommer förbi.' },
];

const previousDays = [3, 4, 5, 4, 3, 5];
type BookingStage = 'listing' | 'booked' | 'paid' | 'collected';
const previewFeatures: Record<string, AnalyticsDemoFeature> = { eggs: 'egg_log', flock: 'hens', sales: 'egg_sales' };

/** Local, deliberately separate from the signed-in app and its demo API shim. */
export default function LandingProductPreview() {
  const [tab, setTab] = useState('eggs');
  const [eggs, setEggs] = useState(2);
  const [selectedHen, setSelectedHen] = useState(0);
  const [packs, setPacks] = useState(1);
  const [booking, setBooking] = useState<BookingStage>('listing');
  const [notice, setNotice] = useState('');
  const usedFeatures = useRef(new Set<AnalyticsDemoFeature>());
  const signupTracked = useRef(false);
  const hen = hens[selectedHen];
  const bookingAction = {
    listing: { next: 'booked', label: 'Visa bokningsexempel' },
    booked: { next: 'paid', label: 'Markera betald i exemplet' },
    paid: { next: 'collected', label: 'Markera hämtad i exemplet' },
    collected: { next: 'listing', label: 'Prova en ny exempelbokning' },
  } satisfies Record<BookingStage, { next: BookingStage; label: string }>;

  function trackFeature(feature: AnalyticsDemoFeature) {
    if (usedFeatures.current.has(feature)) return;
    if (usedFeatures.current.size === 0) trackEvent('Demo Opened', { source: 'landing_preview' });
    usedFeatures.current.add(feature);
    trackEvent('Demo Feature Used', { feature, source: 'landing_preview' });
  }

  function trackSignup() {
    if (signupTracked.current) return;
    signupTracked.current = true;
    trackEvent('CTA Register Clicked', { source: 'landing_preview' });
    trackEvent('Demo To Signup', { source: 'landing_preview', feature: previewFeatures[tab] });
  }

  function reset() {
    setEggs(2);
    setSelectedHen(0);
    setPacks(1);
    setBooking('listing');
    setNotice('Exemplet är återställt.');
  }

  function changeEggs(change: number) {
    trackFeature('egg_log');
    const count = Math.max(0, Math.min(99, eggs + change));
    setEggs(count);
    setNotice(`${count} ägg i exemplet. Inget sparas i ett konto.`);
  }

  function changeBooking(next: BookingStage) {
    trackFeature('egg_sales');
    setBooking(next);
    const messages = {
      listing: 'Bokningsexemplet är återställt.',
      booked: `Exempelbokning: ${packs} ${packs === 1 ? 'karta' : 'kartor'}, ${packs * 60} kronor. Ingen bokning skickas.`,
      paid: 'Exempelbokningen är markerad som betald. Ingen betalning görs.',
      collected: 'Exempelbokningen är markerad som hämtad.',
    };
    setNotice(messages[next]);
  }

  return (
    <section id="prova-honsgarden" className="home-preview-section" aria-labelledby="yard-preview-heading">
      <div className="yard-wrap preview-layout">
        <div className="preview-intro">
          <p className="section-eyebrow">Prova utan konto</p>
          <h2 id="yard-preview-heading" className="section-heading">Prova en dag i Hönsgården</h2>
          <a href="/demo" className="yard-demo-link">Öppna hela demogården <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
        <div className="demo-shell">
          <div className="demo-top-bar"><p className="demo-badge">Lillgården · Exempeldata</p></div>
          <Tabs value={tab} onValueChange={(value) => { setTab(value); setNotice(''); trackFeature(previewFeatures[value]); }}>
            <TabsList aria-label="Prova Hönsgårdens funktioner" className="demo-tabs-bar">
              <TabsTrigger value="eggs" className="demo-tab">Ägglogg</TabsTrigger>
              <TabsTrigger value="flock" className="demo-tab">Min flock</TabsTrigger>
              <TabsTrigger value="sales" className="demo-tab">Agdas äggbod</TabsTrigger>
            </TabsList>

            <div className="demo-screen">
              <TabsContent value="eggs" className="demo-panel">
                <div className="egg-logger-top">
                  <div className="egg-logger-controls">
                    <h3 className="egg-logger-label">Dagens ägg</h3>
                    <p className="preview-egg-total"><strong data-testid="preview-egg-count">{eggs}</strong><span>ägg i exemplet</span></p>
                    <button type="button" className="hen-chip" aria-label="Ta bort ett ägg i exemplet" disabled={eggs === 0} onClick={() => changeEggs(-1)}><Minus size={15} aria-hidden="true" /> Ta bort ett ägg</button>
                  </div>
                  <button id="preview-add-egg" type="button" className="new-egg-disc" aria-label="Lägg till ett ägg i exemplet" disabled={eggs === 99} onClick={() => changeEggs(1)}><Plus size={20} aria-hidden="true" /><span>1 ägg</span></button>
                </div>
                <div className="egg-count-summary"><h3>Flockens vecka</h3><p><strong>{24 + eggs}</strong> ägg</p></div>
                <div className="preview-week-bars" aria-hidden="true">
                  {[...previousDays, eggs].map((count, index) => <span key={index}><span style={{ height: Math.max(4, count / Math.max(6, eggs) * 100) + '%' }} /><small>{index === 6 ? 'Idag' : count}</small></span>)}
                </div>
                <p className="sr-only">De föregående sex dagarna: 3, 4, 5, 4, 3 och 5 ägg. Exempeldagen: {eggs} ägg.</p>
                <a className="yard-demo-link" href="/agglogg">Läs om äggloggen <ArrowRight size={15} aria-hidden="true" /></a>
              </TabsContent>

              <TabsContent value="flock" className="demo-panel">
                <h3 className="phone-screen-header">Lillgårdens fem hönor</h3>
                <div className="phone-hen-list" role="group" aria-label="Välj en exempelprofil">
                  {hens.map((item, index) => <button key={item.name} type="button" aria-pressed={selectedHen === index} onClick={() => { setSelectedHen(index); trackFeature('hens'); }} className="phone-hen-row">
                    <span className="hen-avatar" aria-hidden="true">{item.name[0]}</span>
                    <span className="hen-row-text"><strong className="hen-row-name">{item.name}</strong><span className="hen-row-sub">{item.breed}</span></span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>)}
                </div>
                <div className="chore-box" aria-live="polite" aria-atomic="true">
                  <h3>{hen.name}</h3>
                  <p>{hen.breed} · {hen.shell}</p>
                  <p>{hen.note}</p>
                </div>
                <a className="yard-demo-link" href="/app-for-honsagare">Läs om flock och hönsprofiler</a>
              </TabsContent>

              <TabsContent value="sales" className="demo-panel">
                <div className="phone-screen-header"><h3>Agdas äggbod</h3><span className="status-chip">Exempel</span></div>
                <div className="phone-agda-card">
                  <h3>Bergs ägg</h3><p className="demo-hint">12 ägg per karta · 60 kr</p>
                  {booking === 'listing' ? <>
                    <label className="egg-logger-label" htmlFor="yard-preview-packs">Antal kartor i exemplet</label>
                    <select id="yard-preview-packs" value={packs} onChange={(event) => setPacks(Number(event.target.value))}>
                      {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count} {count === 1 ? 'karta' : 'kartor'} · {count * 60} kr</option>)}
                    </select>
                    <p className="phone-agda-row"><span>{packs * 12} ägg</span><strong>{packs * 60} kr</strong></p>
                  </> : <>
                    <p className="demo-hint">Exempelbokning</p>
                    <p>{packs} {packs === 1 ? 'karta' : 'kartor'} · {packs * 12} ägg · {packs * 60} kr</p>
                    <ol aria-label="Exempelbokningens status">
                      {[{ title: 'Bokad', done: true }, { title: 'Betald', done: booking === 'paid' || booking === 'collected' }, { title: 'Hämtad', done: booking === 'collected' }].map((step) => <li key={step.title} className="phone-agda-row"><span>{step.title}</span><span className={'status-chip ' + (step.done ? 'status-chip--done' : 'status-chip--soft')} aria-hidden="true">{step.done ? <Check size={15} /> : 'Väntar'}</span><span className="sr-only">{step.done ? ': klart' : ': väntar'}</span></li>)}
                    </ol>
                  </>}
                  <button type="button" className="yard-button" onClick={() => changeBooking(bookingAction[booking].next)}>{bookingAction[booking].label}<ArrowRight size={16} aria-hidden="true" /></button>
                </div>
                <p className="demo-hint">Inga bokningar skickas eller betalningar görs här. På din säljsida visas dina Swishuppgifter; du följer själv upp betalningen.</p>
                <a className="yard-demo-link" href="/s/bergs-agg">Prova köparens säljsida <ArrowRight size={15} aria-hidden="true" /></a>
              </TabsContent>
            </div>
          </Tabs>
          <div className="preview-footer">
            <p>Påhittade uppgifter. Inget sparas.</p>
            <button type="button" onClick={reset}><RotateCcw size={14} aria-hidden="true" />Börja om</button>
          </div>
          <p role="status" aria-atomic="true" className="preview-status">{notice}</p>
          <a href="/login?mode=register&source=landing_preview" onClick={trackSignup} className="yard-button">Skapa min hönsgård <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  );
}
