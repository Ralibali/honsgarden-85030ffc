import { useState } from 'react';
import { prepareFeedDraft } from '@/lib/feedDiaryDraft';

const fields = [
  { key: 'hens', label: 'Antal värphönor', step: '1', min: '1' },
  { key: 'grams', label: 'Foder per höna och dag (g)', step: 'any', min: '0.1' },
  { key: 'weight', label: 'Säckens vikt (kg)', step: 'any', min: '0.1' },
  { key: 'price', label: 'Säckens pris (kr)', step: 'any', min: '0' },
  { key: 'eggs', label: 'Antal ägg senaste 30 dagarna (valfritt)', step: '1', min: '0' },
] as const;
const money = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const format = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2 });

export default function FeedCostCalculator() {
  const [values, setValues] = useState({ hens: '5', grams: '115', weight: '20', price: '200', eggs: '' });
  const [storageError, setStorageError] = useState(false);
  const hens = Number(values.hens);
  const grams = Number(values.grams);
  const weight = Number(values.weight);
  const price = Number(values.price);
  const dailyGrams = hens * grams;
  const monthlyKg = dailyGrams * 30 / 1000;
  const monthlyCost = monthlyKg * price / weight;
  const hasQuantity = Number.isInteger(hens) && hens >= 1 && grams >= 0.1 && Number.isFinite(monthlyKg);
  const hasCost = values.price.trim() !== '' && price >= 0 && weight >= 0.1 && Number.isFinite(weight) && Number.isFinite(monthlyCost);
  const eggs = Number(values.eggs);
  const hasEggs = values.eggs.trim() !== '';
  const validEggs = Number.isSafeInteger(eggs) && eggs >= 0;
  const perEgg = hasQuantity && hasCost && validEggs && eggs > 0 ? money.format(monthlyCost / eggs) : null;

  function openDiary() {
    if (!perEgg) return;
    const note = [
      'Foderkalkyl för 30 dagar (uppskattning)',
      format.format(hens) + ' värphönor, ' + format.format(grams) + ' g per höna och dag.',
      format.format(weight) + ' kg per säck för ' + money.format(price) + ' kr.',
      format.format(monthlyKg) + ' kg foder för ' + money.format(monthlyCost) + ' kr.',
      format.format(eggs) + ' ägg, ' + perEgg + ' kr per ägg i enbart foder.',
    ].join('\n');
    const path = prepareFeedDraft(note);
    if (path) window.location.assign(path);
    else setStorageError(true);
  }

  return <section id="kalkylator" aria-labelledby="foderkalkyl" className="scroll-mt-24 mx-auto my-8 max-w-3xl rounded-2xl border bg-card p-5 sm:p-8">
    <h2 id="foderkalkyl" className="mb-4 font-serif text-2xl">Räkna ut ditt foderbehov</h2>
    <div className="grid gap-4 sm:grid-cols-2">{fields.map(f => <label key={f.key} className="grid gap-1 text-sm font-medium">
      {f.label}<input type="number" min={f.min} step={f.step} className="min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-base" value={values[f.key]}
        onChange={e => setValues({ ...values, [f.key]: e.target.value })} />
    </label>)}</div>
    <output aria-live="polite" className="mt-4 block font-semibold">
      {hasQuantity ? <>
        <span className="block">{format.format(dailyGrams)} g foder per dag för flocken. På 30 dagar blir det {format.format(monthlyKg)} kg.</span>
        <span className="block">{hasCost ? format.format(monthlyCost) + ' kr på 30 dagar.' : 'Ange säckens vikt och pris för att även räkna ut kostnaden.'}</span>
        {hasEggs && !validEggs && <span className="block">Ange antalet ägg som ett heltal från noll.</span>}
        {hasEggs && eggs === 0 && <span className="block">Blev det inga ägg går det inte att räkna ut en kostnad per ägg.</span>}
        {perEgg && <span className="mt-2 block text-xl">{perEgg} kr per ägg i foder</span>}
      </> : 'Ange antal värphönor i heltal och fodermängd per höna och dag.'}
    </output>
    <p className="mt-2 text-sm">Räkna äggen för samma 30 dagar. Uppskattningen gäller bara foder. Strö, hus och andra kostnader tillkommer.</p>
    {perEgg && <div className="mt-4 rounded-xl bg-muted/50 p-4">
      <button type="button" className="min-h-11 rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground" onClick={openDiary}>Spara i min flock</button>
      <p className="mt-2 text-sm">Öppnar ett utkast i din kostnadsfria dagbok. Logga in i samma flik inom 15 minuter och välj ”Spara inlägg”. Foderinköp och uppföljning i foderjournalen ingår i Plus.</p>
      {storageError && <p role="alert">Webbläsaren kan inte hålla kvar utkastet. Kopiera resultatet till din dagbok i stället.</p>}
    </div>}
    <p className="mt-3 text-sm">
      <a className="font-medium text-primary underline" href="/blogg/foder-till-hons-guide#hur-mycket-ater-en-hona-per-dag">Hur mycket foder äter en höna per dag?</a>
    </p>
  </section>;
}
