import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canShareRecapFile, shareRecapFile } from '@/lib/recapShare';
import { installAndroidShare } from '@/lib/androidShare';

const mocks = vi.hoisted(() => ({ android: true, share: vi.fn() }));
vi.mock('@/lib/nativePlatform', () => ({ isNativeAndroid: () => mocks.android }));
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ share: mocks.share }) }));

const png = new File(['bild'], 'honsar-2026.png', { type: 'image/png' });
const clear = () => { Reflect.deleteProperty(navigator, 'share'); Reflect.deleteProperty(navigator, 'canShare'); };

beforeEach(() => { clear(); mocks.android = true; mocks.share.mockReset().mockResolvedValue(undefined); });
afterEach(clear);

describe('Delning i Android-appen', () => {
  it('lämnar bilden, namnet och texten till Androids delningsmeny', async () => {
    installAndroidShare();
    expect(canShareRecapFile(png)).toBe(true);
    await expect(shareRecapFile(png, { period: 'Mitt hönsår 2026', caption: 'Text och länk' })).resolves.toBe('shared');
    expect(mocks.share).toHaveBeenCalledWith({
      title: 'Mitt hönsår 2026 · Hönsgården', text: 'Text och länk', name: 'honsar-2026.png', png: btoa('bild'),
    });
  });

  it('räknar en stängd delningsmeny som avbruten, inte som fel eller delning', async () => {
    installAndroidShare();
    mocks.share.mockRejectedValue(Object.assign(new Error('Delningen avbröts.'), { code: 'CANCELLED' }));
    await expect(shareRecapFile(png, { period: 'Juni', caption: '' })).resolves.toBe('cancelled');
    mocks.share.mockRejectedValue(new Error('Delningen kunde inte öppnas.'));
    await expect(shareRecapFile(png, { period: 'Juni', caption: '' })).rejects.toThrow('Delningen kunde inte öppnas.');
  });

  it('delar appens egna sidor med adressen på webben', async () => {
    installAndroidShare();
    await navigator.share({ title: 'Ägg', text: 'Färska ägg', url: `${window.location.origin}/s/agg` });
    await navigator.share({ url: 'https://example.se/annat' });
    expect(mocks.share.mock.calls).toEqual([
      [{ title: 'Ägg', text: 'Färska ägg\nhttps://honsgarden.se/s/agg' }],
      [{ title: undefined, text: 'https://example.se/annat' }],
    ]);
  });

  it('lovar bara det Android-klassen klarar', async () => {
    installAndroidShare();
    expect(navigator.canShare({ files: [png, png] })).toBe(false);
    expect(navigator.canShare({ files: [new File(['pdf'], 'a.pdf', { type: 'application/pdf' })] })).toBe(false);
    expect(navigator.canShare({})).toBe(false);
    await expect(navigator.share({})).rejects.toThrow(TypeError);
    expect(mocks.share).not.toHaveBeenCalled();
  });

  it('rör inte webben, iOS eller en WebView som redan kan dela', () => {
    mocks.android = false;
    installAndroidShare();
    expect(navigator.share).toBeUndefined();

    mocks.android = true;
    const own = vi.fn();
    Object.defineProperty(navigator, 'share', { configurable: true, value: own });
    installAndroidShare();
    expect(navigator.share).toBe(own);
  });
});
