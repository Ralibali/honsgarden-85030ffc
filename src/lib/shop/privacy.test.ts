// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { isShopPath, standaloneShop } from "./privacy";
import { initMetaPixel, applyAdsConsent, storeAdsConsent, trackMetaPageView } from "../metaPixel";
import { telemetryPath, hasTelemetryConsent } from "../privacyTelemetry";
import { initGa4, setAnalyticsConsent } from "../ga4Runtime";
afterEach(()=>{
  localStorage.clear();
  history.replaceState(null,"","/");
  vi.restoreAllMocks();
});
describe("Butiken",()=>{
  it("isolates storefront, product, receipt and return paths while preserving the previous thank-you handler",()=>{
    for(const path of ["/butik","/butik#order=example","/butik/angra","/butik/integritet/","/butik/villkor","/butik/vara/EX-1?forhandsvisa=1"]){
      expect(isShopPath(path)).toBe(true);
      expect(standaloneShop(path)).toBe(true);
    }
    for(const path of ["/app/butik","/butik/tack","/butik/previous-link"]){
      expect(isShopPath(path)).toBe(true);
      expect(standaloneShop(path)).toBe(false);
    }
    expect(isShopPath("/butiken")).toBe(false);
    expect(isShopPath("/blogg")).toBe(false);
    expect(telemetryPath("/BUTIK/vara/test")).toBeNull();
  });
  it("does not inject advertising or analytics scripts even when a previous choice allows them",()=>{
    history.replaceState(null,"","/butik/angra#order=example");
    const spy=vi.spyOn(document.head,"appendChild");
    const fb=vi.fn();
    window.fbq=fb;
    try{
      storeAdsConsent(true);
      initMetaPixel();
      applyAdsConsent(true);
      trackMetaPageView("/butik/angra");
      initGa4({measurementId:"G-TEST123",hosts:[location.hostname],excluded:["/butik"],consentKey:"tests"});
      setAnalyticsConsent(true);
      expect(fb).not.toHaveBeenCalled();
      expect(hasTelemetryConsent()).toBe(false);
      expect(spy.mock.calls.some(([el])=>el instanceof HTMLScriptElement)).toBe(false);
    }finally{delete window.fbq;}
  });
});
