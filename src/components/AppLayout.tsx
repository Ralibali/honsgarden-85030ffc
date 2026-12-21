import { getAppContext } from '@/lib/appPages';
import { usePageTitle } from '@/hooks/usePageTitle';
import React, { Suspense, useEffect } from 'react';
// Appens stilar laddas med appen – publika sidor slipper dem (se styles/app-shell.css).
import '@/styles/app-shell.css';
import { Link, Outlet, useLocation } from 'react-router-dom';
import PullToRefresh from '@/components/PullToRefresh';
import { AppSidebar } from './AppSidebar';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { MobileNav } from './MobileNav';
import { QuickEggFAB } from './QuickEggFAB';
import CommandPalette from './CommandPalette';
import AppComingSoonDialog from './AppComingSoonDialog';
import { SuspenseFallback } from './SuspenseFallback';
import { Search } from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { usePwaInstallTracking } from '@/hooks/usePwaInstallTracking';
import { useAchievementRewards } from '@/hooks/useAchievementRewards';
import AchievementUnlockOverlay from '@/components/AchievementUnlockOverlay';
import OfflineBanner from './OfflineBanner';
import { PushNotificationsProvider } from '@/hooks/usePushNotifications';
import { isNativePlatform } from '@/lib/nativePlatform';

function AppLayoutContent() {
  usePwaInstallTracking();
  useAchievementRewards();
  const location = useLocation();
  const appContext = getAppContext(location.pathname);
  usePageTitle(appContext.label);

  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('honsgarden-view');
    return () => document.documentElement.classList.remove('honsgarden-view');
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <SidebarProvider style={{ '--sidebar-width-icon': '4rem' } as React.CSSProperties}>
      <div className="honsgarden-app-shell min-h-dvh flex w-full noise-bg" data-app-section={appContext.section}>
        <AppSidebar />

        <div className="flex-1 flex flex-col min-w-0 min-h-dvh overflow-x-hidden">
          <header className="app-desktop-header hidden md:flex items-center justify-between px-5 sticky top-0 z-30 pt-safe-top">
            <div className="flex items-center gap-3">
              <SidebarTrigger aria-label="Visa eller dölj sidomenyn" className="app-header-action text-muted-foreground hover:text-foreground" />
              <strong className="text-sm font-medium text-foreground">{appContext.label}</strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
                className="app-header-search"
                aria-label="Sök i Hönsgården"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Sök</span>
              </button>
              <NotificationBell />
            </div>
          </header>

          <header className="app-mobile-header flex md:hidden items-center justify-between sticky top-0 z-30">
            <Link to="/app" className="inline-flex min-h-11 items-center gap-2 min-w-0" aria-label="Hönsgården, Idag">
              <img src="/favicon.png" width="24" height="24" alt="" className="rounded-md" />
              <strong className="font-serif text-[17px] font-medium tracking-[-0.02em] text-foreground truncate">Hönsgården</strong>
            </Link>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
                className="app-header-action text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/40"
                aria-label="Sök"
              >
                <Search className="h-5 w-5" aria-hidden="true" />
              </button>
              <NotificationBell />
            </div>
          </header>

          <OfflineBanner />

          <main
            id="main-content"
            tabIndex={-1}
            className="app-main flex-1 px-4 md:px-6 lg:px-8 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pt-6 md:pb-8 relative z-10"
          >
            <Suspense fallback={<SuspenseFallback />}>
              <PullToRefresh>
                <Outlet />
              </PullToRefresh>
            </Suspense>
          </main>
        </div>

        <MobileNav />
        <QuickEggFAB desktopOnly />
        <CommandPalette />
        {!isNativePlatform() && <AppComingSoonDialog />}
        <AchievementUnlockOverlay />
      </div>
    </SidebarProvider>
  );
}


export default function AppLayout() {
  return <PushNotificationsProvider><AppLayoutContent /></PushNotificationsProvider>;
}
