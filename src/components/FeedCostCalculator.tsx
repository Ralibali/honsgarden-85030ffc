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
  const hens = Number(values.hens), grams = Number(values.grams), weight = Number(values.weight), price = Number(values.price);
  const kg = hens * grams * 30 / 1000;
  const cost = kg * price / weight;
  const valid = fields.every(f => values[f.key].trim() && Number(values[f.key]) >= Number(f.min)) && Number.isInteger(hens) && Number.isFinite(cost);
  return <section id="kalkylator" aria-labelledby="foderkalkyl" className="scroll-mt-24 mx-auto my-8 max-w-3xl rounded-2xl border bg-card p-5 sm:p-8">
    <h2 id="foderkalkyl" className="mb-4 font-serif text-2xl">Räkna ut ditt foderbehov</h2>
    <div className="grid gap-4 sm:grid-cols-2">{fields.map(f => <label key={f.key} className="grid gap-1 text-sm font-medium">
      {f.label}<input type="number" min={f.min} step={f.step} className="rounded-lg border bg-background px-3 py-2" value={values[f.key]}
        onChange={e => setValues({ ...values, [f.key]: e.target.value })} />
    </label>)}</div>
    <output aria-live="polite" className="mt-4 block font-semibold">{valid ? format.format(kg) + ' kg foder och ' + format.format(cost) + ' kr på 30 dagar.' : 'Fyll i antal hönor, fodermängd, säckvikt och pris.'}</output>
  </section>;
}
