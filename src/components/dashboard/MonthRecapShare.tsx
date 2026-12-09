import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { trackEvent } from '@/lib/analytics';
import { isNativePlatform } from '@/lib/nativePlatform';
import type { MonthRecap } from '@/lib/monthRecap';
import {
  buildRecapShareData, canShareRecapFile, downloadRecapFile,
  renderRecapSharePng, shareRecapFile, shareRecapText, type RecapShareData,
} from '@/lib/recapShare';
import './month-recap-share.css';

interface Props {
  recap: MonthRecap;
  demo?: boolean;
  className?: string;
}

function ShareContents({ data, isCurrent }: { data: RecapShareData; isCurrent: () => boolean }) {
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [imageError, setImageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showCaption, setShowCaption] = useState(false);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  const native = isNativePlatform();
  const canShareImage = image ? canShareRecapFile(image.file) : false;
  const canShareText = typeof navigator.share === 'function';
  const example = data.example ? 'yes' as const : 'no' as const;
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const stillCurrent = () => mounted.current && isCurrent();

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void renderRecapSharePng(data).then(blob => {
      if (!active || !isCurrent()) return;
      objectUrl = URL.createObjectURL(blob);
      setImage({ file: new File([blob], data.filename, { type: 'image/png' }), url: objectUrl });
    }).catch(() => { if (active && isCurrent()) setImageError(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [data, isCurrent]);

  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
      await navigator.clipboard.writeText(data.caption);
      if (!stillCurrent()) return;
      setMessage('Text och länk kopierade.');
      trackEvent('Recap Link Copied', { example });
    } catch {
      if (!stillCurrent()) return;
      setShowCaption(true);
      setMessage('Markera och kopiera texten nedan.');
      window.setTimeout(() => { if (stillCurrent()) { captionRef.current?.focus(); captionRef.current?.select(); } }, 0);
    }
  };

  const share = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = canShareImage && image
        ? await shareRecapFile(image.file, data)
        : await shareRecapText(data);
      if (!stillCurrent()) return;
      if (result === 'shared') {
        setMessage(canShareImage ? 'Bilden lämnad till delningen.' : 'Texten lämnad till delningen.');
        trackEvent('Recap Exported', { method: canShareImage ? 'native_image' : 'native_text', example });
      }
    } catch {
      if (stillCurrent()) setMessage('Delningen kunde inte öppnas. Du kan kopiera text och länk.');
    } finally { if (stillCurrent()) setBusy(false); }
  };

  const download = () => {
    if (!image || native) return;
    try {
      downloadRecapFile(image.file);
      setMessage('Nedladdningen har startats.');
      trackEvent('Recap Exported', { method: 'download', example });
    } catch { setMessage('Nedladdningen kunde inte starta. Du kan kopiera text och länk.'); }
  };

  return (
    <>
      <DialogTitle className="pr-8 font-serif text-2xl font-normal leading-tight">Dela månadsöversikten</DialogTitle>
      <DialogDescription className="sr-only">Förhandsvisning av bilden och texten som du väljer att dela.</DialogDescription>
      <figure className="m-0">
        {image ? <img className="block h-auto w-full" src={image.url} alt={data.alt} width={1080} height={720} /> : (
          <div className="min-h-40 space-y-3 p-5 text-sm leading-relaxed" role="status">
            <p>{data.period}</p>
            <p>{data.eggs.toLocaleString('sv-SE')} registrerade ägg · {data.loggedDays} av {data.calendarDays} dagar loggade</p>
            <p>{imageError ? 'Bilden kunde inte skapas. Text och länk går fortfarande att dela.' : 'Skapar förhandsvisning…'}</p>
          </div>
        )}
      </figure>
      <p className="m-0 text-[13px] leading-relaxed">Bilden visar månad, registrerade ägg och loggade dagar. Namn och plats ingår inte.</p>
      <div className="grid grid-cols-2 gap-3">
        {(canShareImage || (native && canShareText)) && (
          <Button type="button" className="hg-share-primary min-h-11 h-auto border px-3 py-2.5 whitespace-normal" onClick={() => void share()} disabled={busy}>
            {canShareImage ? 'Dela bild' : 'Dela text och länk'}
          </Button>
        )}
        {!native && (
          <Button type="button" variant={canShareImage ? 'outline' : 'default'} className={`${canShareImage ? 'hg-share-secondary' : 'hg-share-primary'} min-h-11 h-auto border px-3 py-2.5 whitespace-normal`} onClick={download} disabled={!image || busy}>Spara bild</Button>
        )}
        <Button type="button" variant="outline" className="hg-share-secondary min-h-11 h-auto border px-3 py-2.5 whitespace-normal" onClick={() => void copy()} disabled={busy}>Kopiera text och länk</Button>
      </div>
      {native && !canShareImage && <p className="m-0 text-[13px] leading-relaxed">Här kan du dela text och länk. PNG-bilden kan sparas när du använder Hönsgården i webbläsaren.</p>}
      <details className="text-[13px] leading-relaxed" open={showCaption} onToggle={event => setShowCaption(event.currentTarget.open)}>
        <summary className="cursor-pointer py-3">Text och länk</summary>
        <Textarea className="mt-1.5 min-h-40 bg-white text-inherit" ref={captionRef} aria-label="Text att dela" value={data.caption} readOnly rows={5} onFocus={event => event.currentTarget.select()} />
      </details>
      <p className="m-0 min-h-5 text-center text-[13px] leading-relaxed" role="status" aria-live="polite">{message}</p>
    </>
  );
}

export default function MonthRecapShare({ recap, demo = false, className }: Props) {
  const { user } = useAuth();
  const sessionKey = user?.id ?? 'anonymous';
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const activeSession = useRef(sessionKey);
  activeSession.current = sessionKey;
  const isCurrent = useCallback(() => activeSession.current === sessionKey, [sessionKey]);
  const open = openedFor === sessionKey;
  const data = useMemo(() => buildRecapShareData(recap, demo), [recap, demo]);
  useEffect(() => setOpenedFor(null), [sessionKey]);
  if (!data) return null;
  return (
    <Dialog open={open} onOpenChange={next => {
      setOpenedFor(next ? sessionKey : null);
      if (next) trackEvent('Recap Share Opened', { example: demo ? 'yes' : 'no' });
    }}>
      <DialogTrigger asChild>
        <button type="button" className={className ?? 'today-v3__link'}><Share2 size={16} aria-hidden="true" />Dela månadsbild</button>
      </DialogTrigger>
      {open && (
        <DialogContent className="hg-recap-share-modal max-h-[90dvh] max-w-md overflow-y-auto">
          <ShareContents key={`${sessionKey}:${data.monthKey}:${data.eggs}:${data.loggedDays}:${demo}`} data={data} isCurrent={isCurrent} />
        </DialogContent>
      )}
    </Dialog>
  );
}
