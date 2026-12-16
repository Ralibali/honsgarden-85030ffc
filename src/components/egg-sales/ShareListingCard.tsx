import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Download, Egg, ExternalLink, Loader2, MapPin, QrCode, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';
import { formatSellerKr, isSellerListingExpired, sellerUnitPrice, listingShareText, type SellerListing } from '@/lib/eggSalesSeller';
import { normalizeTheme } from '@/lib/eggSaleTheme';

interface Props {
  listing: SellerListing;
  remaining: number | null;
  publicBaseUrl: string;
}

export default function ShareListingCard({ listing, remaining, publicBaseUrl }: Props) {
  const url = `${publicBaseUrl}/s/${encodeURIComponent(listing.slug)}`;
  const theme = normalizeTheme(listing.theme);
  const image = theme.coverUrl || listing.image_url;
  const title = theme.headline || listing.title;
  const expired = isSellerListingExpired(listing);
  const canPromote = listing.is_active && !expired;
  const soldOut = listing.sold_out_manually || remaining === 0;
  const shareText = soldOut ? `${title}\nSlutsålt just nu. Se säljsidan för uppdateringar.\n${url}` : listingShareText({ ...listing, title }, url);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [copied, setCopied] = useState<'link' | 'text' | null>(null);
  const [pdfPending, setPdfPending] = useState(false);
  const pdfLock = useRef(false);
  const resetCopyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();

  useEffect(() => {
    setCopied(null);
    setQrDataUrl(null);
    setQrError(false);
    clearTimeout(resetCopyTimer.current);
    return () => clearTimeout(resetCopyTimer.current);
  }, [url]);

  useEffect(() => {
    if (!qrOpen || !canPromote) return;
    let cancelled = false;
    void import('qrcode').then(async (module) => {
      const qr = module.default ?? module;
      const result = await qr.toDataURL(url, { margin: 2, width: 480, errorCorrectionLevel: 'M', color: { dark: '#1f2a1f', light: '#ffffff' } });
      if (!cancelled) setQrDataUrl(result);
    }).catch(() => { if (!cancelled) setQrError(true); });
    return () => { cancelled = true; };
  }, [qrOpen, url, canPromote]);

  const copy = async (kind: 'link' | 'text') => {
    if (!listing.is_active || isSellerListingExpired(listing)) return;
    try {
      await navigator.clipboard.writeText(kind === 'link' ? url : shareText);
      setCopied(kind);
      trackEvent('Egg Sale Shared', { method: kind });
      clearTimeout(resetCopyTimer.current);
      resetCopyTimer.current = setTimeout(() => setCopied(null), 2400);
    } catch {
      toast({ title: 'Kunde inte kopiera', description: 'Markera texten i fältet och kopiera den.', variant: 'destructive' });
    }
  };

  const share = async () => {
    if (!listing.is_active || isSellerListingExpired(listing)) return;
    if (!navigator.share) { await copy('link'); return; }
    try {
      await navigator.share({ title, text: shareText.replace(url, '').trim(), url });
      trackEvent('Egg Sale Shared', { method: 'native' });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') toast({ title: 'Kunde inte öppna delning', description: 'Kopiera länken i stället.', variant: 'destructive' });
    }
  };

  const downloadPdf = async () => {
    if (pdfLock.current || !listing.is_active || isSellerListingExpired(listing)) return;
    pdfLock.current = true;
    setPdfPending(true);
    try {
      const { downloadEggSaleQrPdf } = await import('@/lib/eggSaleQrPdf');
      await downloadEggSaleQrPdf(listing, publicBaseUrl);
      trackEvent('Egg Sale Shared', { method: 'qr' });
    } catch {
      toast({ title: 'Kunde inte skapa QR-skylten', description: 'Försök igen om en stund.', variant: 'destructive' });
    } finally {
      pdfLock.current = false;
      setPdfPending(false);
    }
  };

  return <div className="egg-share">
    <div className="egg-share__preview">
      <div className="egg-share__image">{image ? <img src={image} alt={title} width="320" height="240" loading="lazy" /> : <Egg size={42} strokeWidth={1.2} aria-hidden="true" />}</div>
      <div className="egg-share__identity"><h3>{title}</h3>{listing.location && <p><MapPin size={14} aria-hidden="true" />{listing.location}</p>}<span className={`egg-share__status ${canPromote && !soldOut ? 'is-open' : ''}`}>{expired ? 'Utgången' : !listing.is_active ? 'Pausad' : soldOut ? 'Slutsåld' : remaining === null ? 'Hämtar tillgängligt antal…' : `${remaining} ${remaining === 1 ? 'karta' : 'kartor'} kvar att boka`}</span></div>
    </div>
    <dl className="egg-share__facts"><div><dt>Pris per karta</dt><dd>{formatSellerKr(sellerUnitPrice(listing))}</dd></div><div><dt>Ägg per karta</dt><dd>{listing.eggs_per_pack} st</dd></div></dl>
    {listing.pickup_info && <p className="egg-share__pickup"><strong>Hämtning</strong>{listing.pickup_info}</p>}
    {!image && <p className="egg-seller__notice">Lägg till ett foto under Redigera så köparen ser vad du säljer.</p>}
    {!listing.pickup_info && !listing.reko_pickup_location && <p className="egg-seller__notice">Lägg till hämtinformation under Redigera.</p>}
    <label className="egg-share__link-field" htmlFor={`${id}-url`}><span>Din länk</span><input id={`${id}-url`} readOnly value={url} onFocus={(event) => event.target.select()} /></label>
    {expired ? <p className="egg-seller__notice">Säljsidan har gått ut. <Link to={`/app/egg-sales?tab=listings&listing=${encodeURIComponent(listing.id)}`}>Hantera den under Säljsidor</Link>.</p> : !listing.is_active && <p className="egg-seller__notice">Aktivera sidan under Säljsidor innan du delar den.</p>}
    <div className="egg-share__actions">
      <Button disabled={!canPromote} onClick={() => void share()}><Share2 size={16} aria-hidden="true" /> Dela säljsida</Button>
      <Button disabled={!canPromote} variant="outline" onClick={() => void copy('link')}>{copied === 'link' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied === 'link' ? 'Länk kopierad' : 'Kopiera länk'}</Button>
      {canPromote && <Button asChild variant="ghost"><Link to={`/s/${encodeURIComponent(listing.slug)}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Öppna</Link></Button>}
    </div>
    <span className="sr-only" role="status">{copied === 'link' ? 'Länken är kopierad' : copied === 'text' ? 'Inlägget är kopierat' : ''}</span>
    {canPromote && <><details className="egg-share__details"><summary>Inlägg att kopiera</summary><label className="sr-only" htmlFor={`${id}-post`}>Förslag på delningstext</label><textarea id={`${id}-post`} rows={5} readOnly value={shareText} onFocus={(event) => event.target.select()} /><Button disabled={!canPromote} variant="outline" onClick={() => void copy('text')}><Copy size={16} aria-hidden="true" />{copied === 'text' ? 'Inlägg kopierat' : 'Kopiera inlägg'}</Button></details>
    <details className="egg-share__details" onToggle={(event) => setQrOpen(event.currentTarget.open)}><summary><QrCode size={16} aria-hidden="true" />QR-kod och skylt</summary><div className="egg-share__qr">{qrDataUrl ? <img src={qrDataUrl} alt={`QR-kod till ${title}`} width="160" height="160" /> : qrError ? <p role="alert">QR-koden kunde inte skapas. Länken ovan fungerar fortfarande.</p> : <span role="status">Skapar QR-kod…</span>}<Button variant="outline" onClick={() => void downloadPdf()} disabled={pdfPending || !canPromote}>{pdfPending ? <Loader2 className="animate-spin" size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}Hämta QR-skylt</Button></div></details></>}
  </div>;
}
