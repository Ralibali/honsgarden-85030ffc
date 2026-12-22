/**
 * Androids WebView saknar navigator.share (https://crbug.com/40540400).
 * Här får Android-appen samma gränssnitt som webben och iOS, så att alla
 * delningsknappar fungerar utan egna undantag. Delningsmenyn öppnas av
 * NativeSharePlugin.java.
 */
import { registerPlugin } from '@capacitor/core';
import { isNativeAndroid } from '@/lib/nativePlatform';

const NativeShare = registerPlugin<{
  share(options: { title?: string; text?: string; name?: string; png?: string }): Promise<void>;
}>('NativeShare');

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Appens egna sidor ligger på localhost. Mottagaren behöver adressen på webben. */
const publicUrl = (url: string) => url.replace(window.location.origin, 'https://honsgarden.se');

/** Appen delar en PNG i taget, eller text och länk. */
function canShare({ title, text, url, files }: ShareData = {}): boolean {
  if (files) return files.length === 1 && files[0].type === 'image/png';
  return Boolean(title || text || url);
}

async function share(data: ShareData = {}): Promise<void> {
  if (!canShare(data)) throw new TypeError('Innehållet går inte att dela.');
  const { title, text, url, files } = data;
  const image = files?.[0];
  try {
    await NativeShare.share({
      title,
      text: [text, url && publicUrl(url)].filter(Boolean).join('\n') || undefined,
      ...(image && { name: image.name, png: await readBase64(image) }),
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'CANCELLED') throw new DOMException('Delningen avbröts.', 'AbortError');
    throw error;
  }
}

export function installAndroidShare(): void {
  if (!isNativeAndroid() || typeof navigator.share === 'function') return;
  Object.defineProperties(navigator, {
    share: { configurable: true, value: share },
    canShare: { configurable: true, value: canShare },
  });
}
