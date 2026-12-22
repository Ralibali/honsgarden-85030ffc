import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function startWithEnglishPhone(native: boolean) {
  vi.resetModules();
  vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB", "en"]);
  const { Capacitor } = await import("@capacitor/core");
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(native);
  return import("@/i18n");
}

describe("språk när telefonen är inställd på engelska", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("mobilappen är på svenska och går inte att byta till engelska av misstag", async () => {
    // Tidigare byggen kan ha sparat engelska i telefonen.
    localStorage.setItem("honsgarden.lang", "en");
    const { default: i18n, setLanguageSafe } = await startWithEnglishPhone(true);
    expect(i18n.language).toBe("sv");
    setLanguageSafe("en");
    expect(i18n.language).toBe("sv");
  });

  it("den internationella webben följer fortfarande telefonens språk", async () => {
    const { default: i18n } = await startWithEnglishPhone(false);
    expect(i18n.language).toMatch(/^en/);
  });
});
