import { formatPlanPrice, PLANS } from '@/lib/entitlements';

const monthly = formatPlanPrice(PLANS.plus_monthly);
const annually = formatPlanPrice(PLANS.plus_yearly);

export const homeFaqs = [
  { q: 'Kan jag prova utan att skapa konto?', a: 'Ja. Prova äggloggen, hönsprofilerna och ett bokningsexempel direkt på startsidan. Du kan också öppna hela demogården. Allt är exempeldata och inget sparas i ett riktigt konto.' },
  { q: 'Hur fungerar Agdas äggbod?', a: 'Du skapar en säljsida med bild, pris, antal ägg, hämtinformation och dina Swishuppgifter. Köparen skickar en bokningsförfrågan via länken. Du följer upp betalningen själv och markerar bokningen som betald och hämtad i appen.' },
  { q: 'Vad kostar Hönsgården?', a: 'Gratis kostar 0 kr och ger bland annat ägglogg, upp till 10 hönor, hälsologg, dagbok och grundstatistik. Plus kostar ' + monthly + ' eller ' + annually + ' och ger bland annat obegränsat antal hönor, Agda AI och avancerad statistik. Du kan prova Plus i 7 dagar utan kort och väljer sedan hur du vill fortsätta.' },
  { q: 'Behöver jag installera en app?', a: 'Hönsgården fungerar i webbläsaren på mobil, surfplatta och dator. Du kan också lägga till den på mobilens hemskärm för att öppna den som en app.' },
];

