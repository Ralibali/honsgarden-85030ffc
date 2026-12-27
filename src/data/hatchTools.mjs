// Canonical names, paths and descriptions shared by the client and build.
export const hatchTools = {
  klackningskalkylator: {
    h1: 'Kläckningskalkylator',
    title: 'Ruvningskalender för höns, anka, vaktel, gås och kalkon',
    description:
      'Välj fågelart och startdatum för att beräkna när äggen kan kläckas. För hönsägg får du även datum för lysning och uppföljning.',
  },
  klackningsprotokoll: {
    h1: 'Kläckningsprotokoll',
    title: 'Kläckningsprotokoll med egna datum att skriva ut som PDF',
    description:
      'Skapa ett utskrivbart ruvningsprotokoll för din kull. Fyll i art, startdag och antal ägg för att få en daterad rad per dygn.',
  },
  klackningsprocent: {
    h1: 'Kläckningsprocent och befruktningsgrad',
    title: 'Räkna ut kläckningsprocent och befruktningsgrad',
    description:
      'Jämför antalet kläckta kycklingar med alla insatta ägg och med de befruktade äggen. Se vilka siffror du kan räkna ut även om du saknar en uppgift.',
  },
  'kostnad-per-kyckling': {
    h1: 'Kostnad per kyckling',
    title: 'Vad kostar det att föda upp en kyckling?',
    description:
      'Räkna ihop ägg, foder, el, strö och andra utgifter för kullen. Se hur mycket varje uppfödd kyckling har kostat fram till i dag.',
  },
  slaktskapskontroll: {
    h1: 'Släktskapskontroll för höns',
    title: 'Är tuppen och hönan släkt? Jämför två generationer',
    description:
      'Jämför ringnummer i två släktled före en planerad parning. Verktyget visar kända kopplingar och markerar när det saknas uppgifter.',
  },
  'kyckling-vecka-for-vecka': {
    h1: 'Kycklingens utveckling vecka för vecka',
    title: 'Kycklingens första åtta veckor med egna datum',
    description:
      'Följ hönskycklingarna från kläckdagen. Få datum för varje vecka och se vad du kan observera i kullen när fåglarna växer.',
  },
};

export const toolIndex = {
  h1: 'Gratis verktyg för hönsägare',
  title: 'Gratis verktyg för hönsägare',
  description:
    'Planera första flocken, beräkna kläckdatum, skriv ut ett personligt protokoll eller räkna på kostnaden för ägg och kycklingar. Prova direkt utan konto.',
};

export const hatchToolPages = [
  { path: '/verktyg', ...toolIndex },
  ...Object.entries(hatchTools).map(([slug, page]) => ({ path: '/verktyg/' + slug, ...page })),
].map((page) => ({
  ...page,
  title: page.title + ' | Hönsgården',
  route: page.path.slice(1),
  ogImage: '/blog-images/baby-chicks.jpg',
  priority: '0.85',
  changefreq: 'monthly',
}));
