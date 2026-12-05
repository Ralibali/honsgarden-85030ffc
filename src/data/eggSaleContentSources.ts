import type { ContentSource } from '@/components/content/ContentSources';

// Regelpåståenden kontrollerade mot myndigheternas vägledning detta datum.
export const EGG_SALE_REVIEWED = '2026-12-05';

export const EGG_SALE_SOURCE = {
  sales: {
    publisher: 'Livsmedelsverket',
    label: 'Försäljning av hönsägg – försäljningsvägar, registrering och märkning',
    href: 'https://www.livsmedelsverket.se/foretagande-regler-kontroll/regler-for-livsmedelsforetag/primarproduktion/forsaljning-av-honsagg/',
  },
  handling: {
    publisher: 'Livsmedelsverket',
    label: 'Ägg – rengöring, bäst före-dag och dokumentation',
    href: 'https://kontrollwiki.livsmedelsverket.se/artikel/868/agg',
  },
  registration: {
    publisher: 'Jordbruksverket',
    label: 'Registrering av platsen där du håller fjäderfän',
    href: 'https://jordbruksverket.se/djur/lantbruksdjur-och-hastar/fjaderfan/registrering-och-godkannande',
  },
  feed: {
    publisher: 'Jordbruksverket',
    label: 'Skötsel och utfodring av fjäderfän',
    href: 'https://jordbruksverket.se/djur/lantbruksdjur-och-hastar/fjaderfan/skotsel-och-stallmiljo',
  },
  tax: {
    publisher: 'Skatteverket',
    label: 'Hobbyverksamhet – överskott, avdrag och deklaration',
    href: 'https://www.skatteverket.se/privat/skatter/arbeteochinkomst/inkomster/hobby',
  },
} satisfies Record<string, ContentSource>;

export const EGG_SALE_SOURCES: ContentSource[] = [
  EGG_SALE_SOURCE.sales,
  EGG_SALE_SOURCE.handling,
  EGG_SALE_SOURCE.registration,
  EGG_SALE_SOURCE.tax,
];
