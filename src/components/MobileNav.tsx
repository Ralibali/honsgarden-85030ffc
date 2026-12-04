import { Home, Egg, Bird, MoreHorizontal, BookOpen, Moon, Sun, X } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { useState, useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { useAuth } from '@/hooks/useAuth';
import { useIsMobile } from '@/hooks/use-mobile';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/integrations/supabase/client';
import { navigationGroups } from './appNavigation';

const tabs = [
  { labelKey: 'dashboard', url: '/app', icon: Home },
  { labelKey: 'mobile.eggs', url: '/app/eggs', icon: Egg },
  { labelKey: 'diary', url: '/app/dagbok', icon: BookOpen },
  { labelKey: 'mobile.flock', url: '/app/hens', icon: Bird },
];

const shortcutKeys = new Set(['tasks', 'health_log', 'statistics', 'agda_ai']);
const moreGroups = [
  { labelKey: 'mobile.shortcuts', items: navigationGroups.flatMap(group => group.items.filter(item => shortcutKeys.has(item.titleKey))) },
  ...navigationGroups.map(group => ({
    ...group,
    items: group.items.filter(item => !shortcutKeys.has(item.titleKey) && !tabs.some(tab => tab.url === item.url)),
  })),
];

export function MobileNav() {
  const isMobile = useIsMobile();
  return isMobile ? <MobileMenu /> : null;
}

function MobileMenu() {
  const [showMore, setShowMore] = useState(false);
  const { pathname } = useLocation();
  const moreActive = !tabs.some(tab => matchPath({ path: tab.url, end: tab.url === '/app' }, pathname));
  const { t } = useTranslation('nav');
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const isAdmin = !!user?.id && adminUserId === user.id;
  const isPremium = !!user?.is_premium;

  useEffect(() => {
    if (!user?.id) return;
    const id = user.id;
    let current = true;
    supabase.rpc('has_role', { _user_id: id, _role: 'admin' }).then(({ data }) => {
      if (current) setAdminUserId(data ? id : null);
    });
    return () => { current = false; };
  }, [user?.id]);

  useEffect(() => { setShowMore(false); }, [pathname]);

  return (
    <Dialog.Root open={showMore} onOpenChange={setShowMore}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/35 md:hidden" />
        <Dialog.Content
          className="hg-mobile-menu overscroll-contain border border-border bg-background shadow-lg md:hidden"
          aria-describedby={undefined}
        >
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background px-5 py-2">
            <Dialog.Title className="font-serif text-xl text-foreground">{t('mobile.menu_title')}</Dialog.Title>
            <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted" aria-label={t('common:close')}>
              <X aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </header>
          <div className="divide-y divide-border px-5">
            {moreGroups.map(group => (
              <section key={group.labelKey} className="py-3" aria-labelledby={group.labelKey}>
                <h3 id={group.labelKey} className="mb-1 px-2 font-serif text-base text-muted-foreground">{t(group.labelKey)}</h3>
                <ul className={group.labelKey === 'mobile.shortcuts' ? 'grid grid-cols-2 gap-x-3' : undefined}>
                  {group.items.filter(item => !item.adminOnly || isAdmin).map(item => (
                    <li key={item.url}>
                      <NavLink
                        to={item.url}
                        onClick={() => setShowMore(false)}
                        className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-2 text-sm text-foreground hover:bg-muted"
                        activeClassName="bg-muted font-semibold text-primary"
                      >
                        {t(item.titleKey)}
                        {item.premium && !isPremium && <span className="text-xs font-normal text-muted-foreground">Plus</span>}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="flex min-h-11 w-full items-center gap-3 px-2 py-3 text-sm text-foreground hover:bg-muted"
            >
              {theme === 'dark' ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
              {t(theme === 'dark' ? 'sidebar.theme_light' : 'sidebar.theme_dark')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>

      <nav className="hg-bottom-nav fixed bottom-0 left-0 right-0 z-50 md:hidden pb-safe-bottom" aria-label={t('mobile.main_nav')}>
        <div className="flex items-center justify-around h-16 px-1">
          {tabs.map(item => (
            <NavLink
              key={item.url}
              to={item.url}
              end={item.url === '/app'}
              className="hg-bottom-nav__item"
              activeClassName="is-active"
              onClick={() => setShowMore(false)}
            >
              <span className="hg-bottom-nav__icon"><item.icon aria-hidden="true" className="size-5" /></span>
              <span>{t(item.labelKey)}</span>
            </NavLink>
          ))}
          <Dialog.Trigger asChild>
            <button
              type="button"
              className={`hg-bottom-nav__item ${showMore || moreActive ? 'is-active' : ''}`}
              aria-label={t('mobile.open_menu')}
            >
              <span className="hg-bottom-nav__icon"><MoreHorizontal aria-hidden="true" className="size-5" /></span>
              <span>{t('mobile.more')}</span>
            </button>
          </Dialog.Trigger>
        </div>
      </nav>
    </Dialog.Root>
  );
}
