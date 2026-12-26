import type { AnalyticsSource } from '@/lib/analytics';
import type { MonthRecap } from '@/lib/monthRecap';
import { isIsoDay } from '@/lib/isoDay';

/** En gemensam, opersonlig modell för förhandsbild, PNG och delningstext. */
export interface RecapShareData {
  monthKey: string;
  period: string;
  eggs: number;
  loggedDays: number;
  calendarDays: number;
  example: boolean;
  url: string;
  caption: string;
  alt: string;
  filename: string;
}

/** Källor som en delad länk får bära med sig till provflocken och registreringen. */
const SHARE_SOURCES = ['month_recap_share', 'year_recap_share'] as const satisfies readonly AnalyticsSource[];
export type ShareSource = (typeof SHARE_SOURCES)[number];

export function parseShareSource(value: string | null): ShareSource | null {
  return SHARE_SOURCES.find((source) => source === value) ?? null;
}

const shareUrl = (source: ShareSource) => `https://honsgarden.se/demo?source=${source}`;
export const RECAP_SHARE_URL = shareUrl('month_recap_share');
export const YEAR_SHARE_URL = shareUrl('year_recap_share');

export function buildRecapShareData(recap: MonthRecap, example = false): RecapShareData | null {
  if (!isIsoDay(`${recap.monthKey}-01`)) return null;
  const [year, month] = recap.monthKey.split('-').map(Number);
  const calendarDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!Number.isSafeInteger(recap.totalEggs) || recap.totalEggs < 0
    || !Number.isInteger(recap.loggedDays) || recap.loggedDays < 1 || recap.loggedDays > calendarDays) return null;
  const period = new Date(`${recap.monthKey}-15T12:00:00Z`).toLocaleDateString('sv-SE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const title = `${period.charAt(0).toUpperCase()}${period.slice(1)}`;
  const facts = `${recap.totalEggs.toLocaleString('sv-SE')} registrerade ägg på ${recap.loggedDays} av ${calendarDays} dagar`;
  const qualifier = 'Dagar utan registrering ingår inte i summan.';
  const caption = `${example ? 'Exempel från Hönsgården' : 'Min flock'} · ${title}\n${facts}. ${qualifier}\nProva med en exempelflock: ${RECAP_SHARE_URL}`;
  return {
    monthKey: recap.monthKey, period: title, eggs: recap.totalEggs,
    loggedDays: recap.loggedDays, calendarDays, example,
    url: RECAP_SHARE_URL, caption,
    alt: `${example ? 'Exempeldata. ' : ''}${title}: ${facts}. ${qualifier} Hönsgården.`,
    filename: `honsgarden-${recap.monthKey}${example ? '-exempel' : ''}.png`,
  };
}

/** Juice-layouten ritas direkt, så förhandsvisningen är exakt den exporterade bilden.
 * Inga privata bilder, hönnamn, konton, gårdsnamn eller adresser lämnar datamodellen.
 */
export async function renderRecapSharePng(data: RecapShareData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Bilden kunde inte skapas i den här webbläsaren.');
  const ink = '#143600';
  const paper = '#fffdf3';
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffe7a5';
  ctx.fillRect(0, 0, 1080, 218);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 1078, 718);
  const rule = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const text = (value: string, x: number, y: number, size: number, serif = false, maxWidth?: number) => {
    ctx.fillStyle = ink;
    ctx.font = `${size}px ${serif ? 'Georgia, serif' : 'Arial, sans-serif'}`;
    ctx.fillText(value, x, y, maxWidth);
  };
  text('MÅNADSÖVERSIKT', 54, 65, 24);
  text(data.period, 54, 151, 68, true, 950);
  rule(0, 218, 1080, 218);
  text('REGISTRERADE ÄGG', 54, 278, 22);
  text('LOGGADE DAGAR', 594, 278, 22);
  text(data.eggs.toLocaleString('sv-SE'), 54, 388, 94, true, 430);
  text(String(data.loggedDays), 594, 388, 94, true, 220);
  text(`av ${data.calendarDays} dagar`, 594, 435, 28);
  rule(540, 218, 540, 478);
  rule(0, 478, 1080, 478);
  text(data.example ? 'EXEMPELDATA · PROVFLOCK' : 'FRÅN MINA REGISTRERINGAR', 54, 535, 22);
  text('Dagar utan registrering ingår inte i summan.', 54, 580, 26, false, 970);
  rule(0, 620, 1080, 620);
  text('Hönsgården', 54, 683, 42, true);
  text('honsgarden.se/demo', 700, 679, 28, false, 330);
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('Bilden kunde inte skapas. Försök igen.')), 'image/png',
  ));
}

export type ShareResult = 'shared' | 'cancelled';

function wasCancelled(error: unknown): boolean {
  // DOMException kan komma från en annan realm och är inte alltid instanceof Error.
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}

export function canShareRecapFile(file: File): boolean {
  try { return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }); }
  catch { return false; }
}

/** Avbruten systemdelning gör inget annat; den kopierar eller laddar aldrig ner. */
export async function shareRecapFile(file: File, data: Pick<RecapShareData, 'period' | 'caption'>): Promise<ShareResult> {
  try {
    await navigator.share({ files: [file], title: `${data.period} · Hönsgården`, text: data.caption });
    return 'shared';
  } catch (error) {
    if (wasCancelled(error)) return 'cancelled';
    throw error;
  }
}

export async function shareRecapText(data: RecapShareData): Promise<ShareResult> {
  try {
    await navigator.share({ title: `${data.period} · Hönsgården`, text: data.caption });
    return 'shared';
  } catch (error) {
    if (wasCancelled(error)) return 'cancelled';
    throw error;
  }
}

/** Kallas bara för webben; native WebView utan filplugin erbjuds textdelning. */
export function downloadRecapFile(file: File): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // WebKit behöver få läsa URL:en innan den frisläpps.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
