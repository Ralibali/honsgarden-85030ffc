// @vitest-environment node
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

describe('patched asset generation tooling', () => {
  it('can decode, resize and encode a PNG with the patched libvips package', async () => {
    const source = await sharp({ create: { width: 8, height: 8, channels: 4, background: '#369' } }).png().toBuffer();
    const result = await sharp(source).resize(4, 4).png().toBuffer();
    const meta = await sharp(result).metadata();
    expect(meta).toMatchObject({ width: 4, height: 4, format: 'png' });
  });
  it('does not pull an obsolete nested Capacitor CLI through the asset generator', () => {
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
    expect(lock.packages['node_modules/@capacitor/assets'].version).toBe('4.0.0');
    expect(lock.packages['node_modules/@capacitor/assets/node_modules/@capacitor/cli']).toBeUndefined();
    expect(lock.packages['node_modules/sharp'].version).toBe('0.35.6');
  });
});
