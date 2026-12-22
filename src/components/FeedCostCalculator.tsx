import { useState } from 'react';

const fields = [
  { key: 'hens', label: 'Antal värphönor', step: '1', min: '1' },
  { key: 'grams', label: 'Foder per höna och dag (g)', step: 'any', min: '0.1' },
  { key: 'weight', label: 'Säckens vikt (kg)', step: 'any', min: '0.1' },
  { key: 'price', label: 'Säckens pris (kr)', step: 'any', min: '0' },
] as const;
const format = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2 });

export default function FeedCostCalculator() {
  const [values, setValues] = useState({ hens: '5', grams: '115', weight: '20', price: '200' });
  const hens = Number(values.hens);
  const grams = Number(values.grams);
  const weight = Number(values.weight);
  const price = Number(values.price);
  const dailyGrams = hens * grams;
  const monthlyKg = dailyGrams * 30 / 1000;
  const monthlyCost = monthlyKg * price / weight;
  const hasQuantity = Number.isInteger(hens) && hens >= 1 && grams >= 0.1 && Number.isFinite(monthlyKg);
  const hasCost = values.price.trim() !== '' && price >= 0 && weight >= 0.1 && Number.isFinite(weight) && Number.isFinite(monthlyCost);
  return <section id="kalkylator" aria-labelledby="foderkalkyl" className="scroll-mt-24 mx-auto my-8 max-w-3xl rounded-2xl border bg-card p-5 sm:p-8">
    <h2 id="foderkalkyl" className="mb-4 font-serif text-2xl">Räkna ut ditt foderbehov</h2>
    <div className="grid gap-4 sm:grid-cols-2">{fields.map(f => <label key={f.key} className="grid gap-1 text-sm font-medium">
      {f.label}<input type="number" min={f.min} step={f.step} className="rounded-lg border bg-background px-3 py-2" value={values[f.key]}
        onChange={e => setValues({ ...values, [f.key]: e.target.value })} />
    </label>)}</div>
    <output aria-live="polite" className="mt-4 block font-semibold">
      {hasQuantity ? <>
        <span className="block">{format.format(dailyGrams)} g foder per dag för flocken. På 30 dagar blir det {format.format(monthlyKg)} kg.</span>
        <span className="block">{hasCost ? format.format(monthlyCost) + ' kr på 30 dagar.' : 'Ange säckens vikt och pris för att även räkna ut kostnaden.'}</span>
      </> : 'Ange antal värphönor i heltal och fodermängd per höna och dag.'}
    </output>
    <p className="mt-3 text-sm">
      <a className="font-medium text-primary underline" href="/blogg/foder-till-hons-guide#hur-mycket-ater-en-hona-per-dag">Hur mycket foder äter en höna per dag?</a>
    </p>
  </section>;
}
