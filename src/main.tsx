import './lib/initGa4';
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./mobile.css";
import "./honsgarden-home-v3.css";
import "./honsgarden-public-home.css";
import "./honsgarden-home-chrome.css";
import "./app-fonts.css";
import "./home-fonts.css";
import "./i18n"; // initierar i18next (sv + en) före render
import { installAndroidShare } from "@/lib/androidShare";
import { installGlobalErrorHandlers } from "@/lib/errorLogger";
import { isStandalonePwa, recoverStalePwaShell } from "@/lib/pwaUpdate";
import { isNativePlatform } from "@/lib/nativePlatform";
import { preloadPrerenderedPage } from "@/lib/prerenderedPages";

document.documentElement.classList.toggle('native-app', isNativePlatform());
installAndroidShare();
if (isNativePlatform()) {
  void import('@/lib/nativeAuth').then(({ initializeNativeAuth }) => initializeNativeAuth())
    .catch(() => console.warn('Native authentication could not initialize'));
}

// Restore theme preference before render to avoid flash
try {
  if (localStorage.getItem('theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch { /* Blocked browser storage must not prevent registration from loading. */ }

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  // Samma nyckel läses som en försöksräknare i lazyWithRetry – spara ett antal,
  // inte en tidsstämpel, annars slås båda återhämtningsvägarna ut.
  const key = 'chunk_reload_attempted_v1';
  const attempts = Number(sessionStorage.getItem(key) ?? '0') || 0;
  if (attempts === 0) {
    sessionStorage.setItem(key, '1');
    if (isStandalonePwa()) {
      void recoverStalePwaShell('preload-error');
    } else {
      window.location.reload();
    }
  }
});

// Rensa flaggan efter lyckad mount så nästa session inte tror att
// det redan reloadats
window.addEventListener('load', () => {
  setTimeout(() => sessionStorage.removeItem('chunk_reload_attempted_v1'), 5000);
});

// Fånga oinfångade fel och unhandled promise-rejections innan render
installGlobalErrorHandlers();

const root = document.getElementById("root")!;

// The prerender script writes standalone SEO HTML, not server-rendered <App />.
// Keep that content until React commits, then replace it. Hydration would attach
// App to a different tree (also on /login's fallback shell), causing #418/#423.
const mount = () => createRoot(root).render(<App />);
const pageReady = preloadPrerenderedPage(window.location.pathname);
if (pageReady) void pageReady.then(mount, mount);
else mount();
