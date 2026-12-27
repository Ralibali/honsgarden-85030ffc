import { Card } from '@/components/ui/card';
import PublicToolPage from '@/components/tools/PublicToolPage';
import Protocol from '@/components/tools/Protocol';
import HatchMetrics from '@/components/tools/HatchMetrics';
import RingCheck from '@/components/tools/RingCheck';
import ChickWeeks from '@/components/tools/ChickWeeks';
import { hatchTools } from '@/data/hatchTools.mjs';

const tools = {
  klackningsprotokoll: {
    body: <Protocol />,
    related: ['klackningskalkylator', 'klackningsprocent'],
    faqs: [
      {
        q: 'Varför börjar protokollet på dag 0?',
        a: 'Startdatumet är dagen då äggen lades in. Efter ett helt dygn är det dag 1. Den sista raden är en uppskattning av ruvningstiden.',
      },
      {
        q: 'Kan jag använda bladet när en höna ruvar?',
        a: 'Ja. Fyll i de observationer som gäller din kull. Kolumnerna för maskinens värden kan lämnas tomma.',
      },
    ],
  },
  klackningsprocent: {
    body: <HatchMetrics tool="klackningsprocent" />,
    related: ['kostnad-per-kyckling', 'kyckling-vecka-for-vecka'],
    faqs: [
      {
        q: 'Hur beräknas befruktningsgraden?',
        a: 'Dela antalet befruktade ägg med alla insatta ägg och multiplicera med hundra. Ett okänt antal ger ingen procentsats.',
      },
      {
        q: 'Hur jämför jag olika kullar?',
        a: 'Använd samma nämnare för båda kullarna. För ett samlat resultat summerar du antalen först och räknar sedan på totalsiffrorna.',
      },
    ],
  },
  'kostnad-per-kyckling': {
    body: <HatchMetrics tool="kostnad-per-kyckling" />,
    related: ['klackningsprocent', 'kyckling-vecka-for-vecka'],
    faqs: [
      {
        q: 'Vilket antal ska jag använda?',
        a: 'Räkna de kycklingar som uppnått den ålder du följer upp. Ta med alla utgifter för hela gruppen under perioden.',
      },
      {
        q: 'Kan jag räkna på egna ägg?',
        a: 'Ja. Ange till exempel vad äggen kostade att producera. Använd samma metod för alla kullar du jämför.',
      },
    ],
  },
  slaktskapskontroll: {
    body: <RingCheck />,
    related: ['klackningskalkylator', 'klackningsprotokoll'],
    faqs: [
      {
        q: 'Vad gör jag om två ringar har samma siffra?',
        a: 'Ge varje fågel en unik kod, exempelvis med färg eller årtal. Använd bara samma kod när du vet att det är samma individ.',
      },
      {
        q: 'Kan kontrollen utesluta släktskap?',
        a: 'Nej. Den jämför bara de djur och släktled som du har angett. Ett tomt fält ger ingen information om härstamningen.',
      },
    ],
  },
  'kyckling-vecka-for-vecka': {
    body: <ChickWeeks />,
    related: ['kostnad-per-kyckling', 'klackningsprocent'],
    faqs: [
      {
        q: 'Hur räknas den första veckan?',
        a: 'Kläckdagen ingår i vecka ett. Sju dygn senare börjar den andra veckan. Om kullen kläcktes under flera dagar kan du följa varje kläckdatum för sig.',
      },
      {
        q: 'Kan jag jämföra två kullar?',
        a: 'Skriv upp vad du ser vid samma ålder i varje kull. Notera gärna ras, datum och antal för att göra jämförelsen tydligare.',
      },
    ],
  },
};

export default function HatchTools({ tool }: { tool: keyof typeof tools }) {
  const { h1, title, description } = hatchTools[tool];
  const { faqs, related, body } = tools[tool];
  return (
    <PublicToolPage
      key={tool}
      tool={tool}
      title={title + ' | Hönsgården'}
      h1={h1}
      eyebrow="Gratis verktyg"
      intro={description}
      description={description}
      path={'/verktyg/' + tool}
      faqs={faqs}
      related={related.map((key) => ({
        href: '/verktyg/' + key,
        label: hatchTools[key].h1,
        description: hatchTools[key].description,
      }))}
    >
      <Card className="rounded-2xl p-5 sm:p-8">{body}</Card>
    </PublicToolPage>
  );
}
