import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Calculator,
  CircleDollarSign,
  Egg,
  FileCheck2,
  House,
  Map,
  Scale,
  Bird,
  CalendarDays,
  NotebookPen,
  GitBranch,
} from 'lucide-react';
import LandingNavbar from '@/components/LandingNavbar';
import { useSeo } from '@/hooks/useSeo';
import { hatchTools, toolIndex } from '@/data/hatchTools.mjs';

const LandingFooter = lazy(() => import('@/components/LandingFooter'));

const sections = [
  {
    title: 'Ruvning och avel',
    tools: [
      { slug: 'klackningskalkylator', icon: CalendarDays, ...hatchTools.klackningskalkylator },
      { slug: 'klackningsprotokoll', icon: NotebookPen, ...hatchTools.klackningsprotokoll },
      { slug: 'klackningsprocent', icon: Egg, ...hatchTools.klackningsprocent },
      { slug: 'slaktskapskontroll', icon: GitBranch, ...hatchTools.slaktskapskontroll },
    ],
  },
  {
    title: 'Kycklingarnas första tid',
    tools: [
      { slug: 'kyckling-vecka-for-vecka', icon: Bird, ...hatchTools['kyckling-vecka-for-vecka'] },
      { slug: 'kostnad-per-kyckling', icon: CircleDollarSign, ...hatchTools['kostnad-per-kyckling'] },
    ],
  },
  {
    title: 'Flock, hönshus och ekonomi',
    tools: [
      {
        slug: 'flockplanerare',
        icon: Map,
        h1: 'Flockplanerare',
        description: 'Jämför raser och uppskatta hur många ägg du kan få.',
      },
      {
        slug: 'honshusritare',
        icon: House,
        h1: 'Hönshusritare',
        description: 'Placera inredningen och räkna på ytan i ditt hönshus.',
      },
      {
        slug: 'vad-kostar-hons',
        icon: Calculator,
        h1: 'Vad kostar det att skaffa höns?',
        description: 'Jämför startkostnad och årliga utgifter för olika alternativ.',
      },
      {
        slug: 'aggkalkylator',
        icon: Scale,
        h1: 'Äggkalkylator',
        description: 'Se vad fodret kostar per ägg och räkna på lönsamheten.',
      },
      {
        slug: 'aggregler-vagvisare',
        icon: FileCheck2,
        h1: 'Äggregler för din gård',
        description: 'Gå igenom checklistan inför din första äggförsäljning.',
      },
    ],
  },
];

const list = sections
  .flatMap((section) => section.tools)
  .map(({ slug, h1 }, index) => ({
    '@type': 'ListItem',
    name: h1,
    position: index + 1,
    url: 'https://honsgarden.se/verktyg/' + slug,
  }));

export default function ToolIndex() {
  useSeo({
    path: '/verktyg',
    title: toolIndex.title + ' | Hönsgården',
    description: toolIndex.description,
    jsonLd: { '@type': 'ItemList', name: toolIndex.h1, itemListElement: list },
  });

  return (
    <div className="min-h-dvh bg-background">
      <LandingNavbar />
      <main id="main-content" className="mx-auto max-w-5xl px-5 pt-28 sm:px-8 pb-16">
        <h1 className="font-serif text-4xl sm:text-5xl tracking-tight">{toolIndex.h1}</h1>
        <p className="max-w-2xl mt-4 text-muted-foreground leading-relaxed">{toolIndex.description}</p>
        {sections.map(({ title, tools }) => (
          <section key={title} className="mt-10">
            <h2 className="font-serif text-2xl mb-3">{title}</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {tools.map(({ slug, icon: Icon, h1, description }) => (
                <li key={slug}>
                  <Link
                    to={'/verktyg/' + slug}
                    className="group flex gap-3 h-full border rounded-2xl bg-card p-5 hover:border-primary focus-visible:ring-2 ring-primary"
                  >
                    <Icon className="mt-1 shrink-0 size-5 text-primary" aria-hidden />
                    <div className="flex-1">
                      <h3 className="font-semibold">{h1}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
                    </div>
                    <ArrowUpRight
                      aria-hidden
                      className="size-4 shrink-0 mt-1 text-primary group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
      <Suspense fallback={null}>
        <LandingFooter />
      </Suspense>
    </div>
  );
}
