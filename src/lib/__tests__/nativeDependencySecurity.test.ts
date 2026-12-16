import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8');

describe('native bridge security release (GHSA-7h4g-wwcm-g79w)', () => {
  it('keeps the JavaScript, CLI, Android and iOS releases aligned on patched Capacitor 8', () => {
    const manifest = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    const version: string = lock.packages['node_modules/@capacitor/core'].version;
    const [major, minor] = version.split('.').map(Number);
    expect(major).toBe(8); // Capacitor 9 requires a separate native migration.
    expect(minor).toBeGreaterThanOrEqual(7);
    for (const name of ['core', 'android', 'ios', 'cli']) {
      const pkg = '@capacitor/' + name;
      expect(lock.packages['node_modules/' + pkg].version).toBe(version);
      expect(manifest.dependencies[pkg] ?? manifest.devDependencies[pkg]).toBe(version);
    }
    expect(read('ios/App/CapApp-SPM/Package.swift')).toContain('exact: "' + version + '"');
    const resolved = JSON.parse(read('ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved'));
    const pin = resolved.pins.find((p: { identity: string }) => p.identity === 'capacitor-swift-pm');
    expect(pin?.state.version).toBe(version);
    expect(pin?.state.revision).toMatch(/^[a-f0-9]{40}$/);
  });
});
