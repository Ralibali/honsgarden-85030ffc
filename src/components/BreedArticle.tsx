import type { ReactNode } from 'react';
import { Fragment } from 'react';
import type { LongformPage } from '@/data/honsraserContent';
import { subjectImage } from '@/lib/breedImage';
import { slugifyHeading } from '@/lib/blogMarkdown';
import { contextualRegisterCtaForSlug } from '@/lib/contextualRegisterCtas';
import SubjectImage from '@/components/SubjectImage';

// Use real anchors and Swedish collation in both the prerender and the client.
function AlphabeticalBreedLinks({ links }: { links: NonNullable<LongformPage['sections'][number]['links']> }) {
  const groups = new Map<string, typeof links>();
  const sorted = [...links].sort((a, b) => a.label.localeCompare(b.label, 'sv-SE'));
  for (const link of sorted) {
    const letter = link.label[0].toLocaleUpperCase('sv-SE');
    groups.set(letter, [...(groups.get(letter) ?? []), link]);
  }
  return <>
    <nav aria-label="Hoppa till bokstav" className="flex flex-wrap gap-2">
      {[...groups.keys()].map(letter => <a key={letter} href={'#rasgrupp-' + letter} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border bg-card font-medium text-primary underline">{letter}</a>)}
    </nav>
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {[...groups].map(([letter, entries]) => <div key={letter} className="border-t pt-3">
        <h3 id={'rasgrupp-' + letter} className="scroll-mt-24 text-lg font-semibold">{letter}</h3>
        <ul className="mt-1 space-y-3">
          {entries.map(link => {
            const [name, ...detail] = link.label.split(' – ');
            return <li key={link.href}>
              <a className="inline-block py-1 font-medium text-primary underline" href={link.href}>{name}</a>
              {detail.length > 0 && <p className="text-sm text-muted-foreground">{detail.join(' – ')}</p>}
            </li>;
          })}
        </ul>
      </div>)}
    </div>
  </>;
}

export default function BreedArticle({ page, children }: { page: LongformPage; children?: ReactNode }) {
  const image = subjectImage(page.slug);
  const cta = contextualRegisterCtaForSlug(page.slug);
  const related = page.relatedLinks.filter((link, i, links) => links.findIndex(l => l.href === link.href) === i);
  const headings = page.sections.map(s => ({ id: s.id ?? slugifyHeading(s.heading), text: s.heading }));
  const contents = [
    ...headings,
    ...(page.breedTable ? [{ id: 'stor-jamforelsetabell', text: 'Stor jämförelsetabell' }] : []),
    ...(page.faq.length ? [{ id: 'vanliga-fragor', text: 'Vanliga frågor' }] : []),
  ];
  return <article className="mx-auto max-w-3xl px-5 pb-10 pt-24 sm:px-8">
    <nav aria-label="Brödsmulor" className="mb-4 text-sm text-muted-foreground"><a href="/">Hem</a>
      {page.path !== '/honsraser-lista' && <> / <a href="/honsraser-lista">Hönsraser</a></>}
    </nav>
    <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{page.h1}</h1>
    {page.intro.map(p => <p className="mt-4 text-lg leading-relaxed" key={p}>{p}</p>)}
    {page.breedTable && <nav aria-label="Hitta och jämför hönsraser" className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
      <a className="py-2 font-medium text-primary underline" href="#rasguider-a-o">Lista A–Ö</a>
      <a className="py-2 font-medium text-primary underline" href="#stor-jamforelsetabell">Jämför äggfärg och storlek</a>
    </nav>}
    {page.facts && <dl aria-label="Rasfakta" className="my-6 grid gap-x-6 gap-y-3 rounded-2xl border bg-card p-5 sm:grid-cols-2">
      {page.facts.map(f => <div key={f.label}><dt className="text-sm text-muted-foreground">{f.label}</dt><dd className="font-medium">{f.value}</dd></div>)}
    </dl>}
    {image && <SubjectImage image={image} alt={page.photoAlt ?? page.breedName ?? page.h1} />}
    {page.breedName && <a className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-4 py-2 font-medium text-primary" href={'/verktyg/flockplanerare?ras=' + encodeURIComponent(page.breedName.toLowerCase())}>Planera min flock med {page.breedName}</a>}
    <details className="my-6 rounded-xl border bg-card px-4">
      <summary className="cursor-pointer py-3 font-medium">I den här guiden</summary>
      <nav className="pb-3" aria-label="Innehåll"><ul>{contents.map(h => <li key={h.id}><a className="inline-block py-1 underline" href={'#' + h.id}>{h.text}</a></li>)}</ul></nav>
    </details>
    {page.sections.map((section, i) => <section key={headings[i].id} className="my-8 space-y-4">
      <h2 className="scroll-mt-24 font-serif text-2xl sm:text-3xl" id={headings[i].id}>{section.heading}</h2>
      {section.paragraphs.map(p => <p className="leading-relaxed" key={p}>{p}</p>)}
      {section.bullets && <ul className="list-disc space-y-2 pl-5">{section.bullets.map(b => {
        const [text, href] = b.split(' Läs mer: ');
        return <li key={b}>{href ? <><a href={href} className="underline">{text.split(' – ')[0]}</a>{text.slice(text.split(' – ')[0].length)}</> : text}</li>;
      })}</ul>}
      {section.links && (section.alphabetical ? <AlphabeticalBreedLinks links={section.links} /> : <ul className="list-disc space-y-2 pl-5">{section.links.map(l => <li key={l.href + l.label}><a className="underline" href={l.href}>{l.label}</a></li>)}</ul>)}
      {cta?.afterHeading === section.heading && <aside className="my-5 rounded-xl border bg-card p-4"><p>{cta.body}</p><a className="mt-3 inline-block font-medium text-primary underline" href={cta.href}>{cta.button}</a></aside>}
    </section>)}
    {page.breedTable && <section className="my-8">
      <h2 id="stor-jamforelsetabell" className="mb-4 scroll-mt-24 font-serif text-2xl">Stor jämförelsetabell</h2>
      <p className="mb-3 text-sm text-muted-foreground">Värpning och vikt är ungefärliga riktvärden, inte garantier. Individ, linje, ålder och skötsel påverkar utfallet. Tryck på ett rasnamn för mer information.</p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Jämför hönsraser, rulla i sidled">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead><tr>{['Ras', 'Ursprung', 'Vikt', 'Ägg/år', 'Äggfärg', 'Temperament', 'Passar'].map(h => <th scope="col" className="p-2" key={h}>{h}</th>)}</tr></thead>
          <tbody>{page.breedTable.map(b => <tr className="border-t" key={b.namn}><th scope="row" className="p-2">{b.href ? <a className="text-primary underline" href={b.href}>{b.namn}</a> : b.namn}</th>{[b.ursprung,b.vikt,b.agg_per_ar,b.aggfarg,b.temperament,b.passar].map((v,i) => <td className="p-2" key={i}>{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>}
    {page.faq.length > 0 && <section className="my-8"><h2 id="vanliga-fragor" className="scroll-mt-24 font-serif text-2xl">Vanliga frågor</h2>
      {page.faq.map(f => <Fragment key={f.q}><h3 className="mb-1 mt-4 font-semibold">{f.q}</h3><p>{f.a}</p></Fragment>)}
    </section>}
    {page.breedName && !cta && <a href={'/login?mode=register&source=' + page.slug} className="inline-block rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground">Logga ägg från din {page.breedName} — gratis</a>}
    {page.sources && <section className="my-8"><h2 id="kallor" className="font-serif text-2xl">Källor</h2><ul className="mt-3 space-y-2">{page.sources.map(l => <li key={l.href}><a className="underline" href={l.href}>{l.label}</a></li>)}</ul></section>}
    <nav className="my-8" aria-label="Läs vidare"><h2 className="font-serif text-2xl">Läs vidare</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">{related.map(l => <li key={l.href}><a className="text-primary underline" href={l.href}>{l.label}</a></li>)}</ul>
    </nav>
    {children}
  </article>;
}
