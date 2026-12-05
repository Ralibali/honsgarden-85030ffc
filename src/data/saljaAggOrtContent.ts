import type { ContentSource } from '@/components/content/ContentSources';
import type { Ort } from './saljaAggOrter';
import { EGG_SALE_SOURCE } from './eggSaleContentSources';

// Gemensam vägledning för ortssidor. Lokala säljare hämtas separat från
// aktiva annonser; malltext ska inte hitta på efterfrågan, priser eller kundfall.
export type OrtSeoContent = {
  intro: string;
  marknadAvsnitt: string;
  saResonerarKöpare: string;
  prisIOrt: string;
  saSäljerDuMer: string;
  vardagsexempel: string;
  prisTips: string[];
  leveransTips: string[];
  hygienTips: string[];
  vanligaFragor: string[];
  klimatNot: string;
  longTailKeywords: string[];
};

export function buildOrtContent(ort: Ort): OrtSeoContent {
  return {
    intro: ort.localNote ?? `Vill du sälja ägg från egna höns i ${ort.name}? Börja med att ange vad en förpackning innehåller, priset och var äggen hämtas. På den här sidan hittar du vägledning för din säljsida och länkar till aktiva säljare när det finns registrerat utbud i ${ort.name}.`,
    marknadAvsnitt: 'Utbudet på säljsidorna bygger på uppgifter från respektive säljare. Kontrollera pris, lager och hämtinformation hos säljaren innan du bokar eller åker iväg.',
    saResonerarKöpare: 'Beskriv hur dina höns hålls, hur många ägg som ingår och när hämtning kan ske. Använd egna bilder och uppgifter som gäller din flock. Då kan köparen bedöma erbjudandet innan en bokning skickas.',
    vardagsexempel: 'En tydlig säljsida samlar informationen på ett ställe: pris, tillgängliga förpackningar, hämtning och kontaktväg. I Agdas äggbod följer du bokningarna och markerar när du har fått betalt och när äggen är hämtade.',
    prisIOrt: `Du sätter själv priset på dina ägg i ${ort.name}. Räkna på egna kostnader för bland annat foder, strö och förpackningar. Jämför erbjudanden med samma antal ägg och ta hänsyn till kostnaderna när du bedömer lönsamheten.`,
    saSäljerDuMer: `Dela länken till din säljsida där du får annonsera lokalt i ${ort.name}, till exempel i en Facebookgrupp eller på en anslagstavla. Skriv vad som finns att boka och hur hämtning fungerar. Uppdatera lager och hämtinformation när förutsättningarna ändras.`,
    klimatNot: 'Utgå från hur många ägg du faktiskt har att sälja. Justera lagret när produktionen ändras och pausa annonsen om du inte kan ta emot fler bokningar. Kontakta berörda köpare om en redan bokad hämtning behöver flyttas.',
    prisTips: [
      'Ange antal ägg per förpackning tillsammans med priset så att erbjudandet går att jämföra.',
      'Räkna in kostnaderna som hör till försäljningen; en foderkalkyl visar bara en del av kostnaden.',
      'Om du ändrar priset, var tydlig med vilket pris som gäller för redan överenskomna köp.',
    ],
    leveransTips: [
      'Ange hämtplats och de tider du kan lämna ut äggen.',
      'Skriv hur köparen når dig om hämtningen behöver ändras.',
      'Planera för ren, torr och skyddad förvaring vid hämtningen. Undvik direkt sol och stora temperaturväxlingar.',
    ],
    hygienTips: [
      'Vid direktförsäljning kan enklare torrborstning accepteras. Använd inte vatten eller blötläggning för att rengöra äggen.',
      'Förvara äggen rent, torrt och skyddat mot lukt, stötar och direkt solljus, vid en lämplig och så jämn temperatur som möjligt.',
      'Upplys köparen om bäst före-dagen. För hönsägg får den sättas högst 28 dagar efter värpning; äggen ska också levereras till konsumenten inom 28 dagar.',
      'Använd rena, lämpliga förpackningar och följ kraven på dokumentation och märkning för din försäljningsväg.',
    ],
    vanligaFragor: [
      'Hur många ägg ingår i förpackningen och vad kostar den?',
      'Var och när hämtas äggen?',
      'Vilken bäst före-dag har äggen?',
      'Hur kontaktar jag säljaren om bokningen behöver ändras?',
    ],
    longTailKeywords: [`sälja ägg ${ort.name.toLowerCase()}`, `äggförsäljning ${ort.name.toLowerCase()}`],
  };
}

export type FaqItem = { question: string; answer: string; sources?: ContentSource[] };

export function buildOrtFaq(ort: Ort): FaqItem[] {
  // Samma regelinformation ska vara tillgänglig i varje ort, inte slumpas bort.
  return [
    {
      question: `Hur säljer jag ägg lokalt i ${ort.name}?`,
      answer: 'Skapa en säljsida med bild, pris, antal ägg per förpackning och hämtinformation. Dela länken med möjliga köpare. Kontrollera först vilka regler som gäller för din produktion och försäljningsväg.',
    },
    {
      question: `Hur sätter jag pris på mina ägg i ${ort.name}?`,
      answer: 'Utgå från dina egna kostnader och jämför faktiska erbjudanden med samma antal ägg per förpackning. Du bestämmer priset på din säljsida.',
    },
    {
      question: 'Vad behöver jag registrera innan jag säljer ägg?',
      answer: 'Platsen där du håller hönsen ska registreras hos Jordbruksverket, oavsett antal och även om du inte säljer ägg. Registrering av livsmedelsverksamheten hos länsstyrelsen är en separat fråga som beror på verksamheten. Kontrollera Livsmedelsverkets vägledning och kontakta länsstyrelsen om du är osäker på din situation.',
      sources: [EGG_SALE_SOURCE.registration, EGG_SALE_SOURCE.sales],
    },
    {
      question: 'Får jag sälja hönsägg till en butik eller restaurang?',
      answer: 'Hönsägg som säljs till butik eller restaurang ska som huvudregel gå via ett godkänt äggpackeri. Reglerna för direktförsäljning till konsument kan inte användas generellt för dessa försäljningsvägar. Livsmedelsverket beskriver villkoren och särskilda undantag.',
      sources: [EGG_SALE_SOURCE.sales],
    },
    {
      question: 'Vilken bäst före-dag ska äggen ha?',
      answer: 'Köparen ska få information om bäst före-dagen. För hönsägg får den vara högst 28 dagar efter värpningen. Äggen ska levereras till konsumenten inom 28 dagar. Det är en tidsgräns för försäljningen, inte en garanti för hållbarhet vid valfri förvaring.',
      sources: [EGG_SALE_SOURCE.handling],
    },
    {
      question: 'Ska äggen tvättas före försäljning?',
      answer: 'Använd inte vatten eller blötläggning vid direktförsäljning från primärproduktionen. Enklare rengöring, som torrborstning, kan accepteras. Tvättning av hönsägg får bara ske på ett godkänt äggpackeri som har äggtvätt i sitt godkännande.',
      sources: [EGG_SALE_SOURCE.handling],
    },
    {
      question: 'Hur fungerar betalningen med Swish?',
      answer: 'Om säljaren har angett ett Swish-nummer kan köparen betala direkt till säljaren enligt överenskommelsen. Säljaren kontrollerar att pengarna kommit in och markerar bokningen som betald i Agdas äggbod.',
    },
    {
      question: 'Är det skattepliktigt att sälja ägg i liten skala?',
      answer: 'Överskott från hobbyverksamhet ska deklareras och beskattas. Avdrag gäller utgifter som hör till verksamheten. Det finns ingen fast inkomstgräns som avgör om försäljningen är hobby eller näringsverksamhet; bland annat vinstsyfte, självständighet och varaktighet ingår i bedömningen. Spara underlagen och följ Skatteverkets vägledning.',
      sources: [EGG_SALE_SOURCE.tax],
    },
    {
      question: 'Vad gör jag när jag inte har ägg att sälja?',
      answer: 'Uppdatera det tillgängliga lagret eller pausa annonsen. Kontrollera redan mottagna bokningar och kontakta köparen om en överenskommen leverans påverkas.',
    },
  ];
}

export type OrtMeta = { title: string; description: string; keywords: string[] };

export function buildOrtMeta(ort: Ort): OrtMeta {
  return {
    title: `Sälja ägg i ${ort.name} – egen säljsida | Hönsgården`,
    description: `Sälj ägg lokalt i ${ort.name}. Skapa en säljsida med pris, lager och hämtinfo. Läs om bokning, Swish och regler för din äggförsäljning.`,
    keywords: [`sälja ägg ${ort.name.toLowerCase()}`, `äggförsäljning ${ort.name.toLowerCase()}`],
  };
}

export type OrtImage = {
  src: string;
  assetKey: 'coop' | 'farm' | 'eggs' | 'hen';
  alt: string;
  caption: string;
};

// Gemensamma illustrationsbilder får inte utges för att visa lokala säljare.
export function buildOrtImages(): { coop: OrtImage; farm: OrtImage; eggs: OrtImage } {
  return {
    coop: {
      src: '/src/assets/hero-coop.webp', assetKey: 'coop',
      alt: 'Höns i gräset framför ett hönshus',
      caption: 'Illustrationsbild av hönshållning.',
    },
    farm: {
      src: '/src/assets/hero-farm.webp', assetKey: 'farm',
      alt: 'Höns framför en röd lada',
      caption: 'Illustrationsbild av en gårdsmiljö.',
    },
    eggs: {
      src: '/src/assets/eggs-basket.jpg', assetKey: 'eggs',
      alt: 'Vita och bruna ägg i en korg på ett bord',
      caption: 'Illustrationsbild av ägg.',
    },
  };
}

export function buildOrtHenImage(): OrtImage {
  return {
    src: '/src/assets/hen-portrait.jpg', assetKey: 'hen',
    alt: 'En brun höna vid ett rede med ägg',
    caption: 'Illustrationsbild av en höna i hönshuset.',
  };
}
