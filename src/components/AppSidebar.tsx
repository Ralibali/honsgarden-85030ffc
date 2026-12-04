import { useState, useEffect } from 'react';
import { Feather, LogOut, ChevronDown, Sun, Moon } from 'lucide-react';
import { navigationGroups, type NavItem } from './appNavigation';
import { NavLink } from '@/components/NavLink';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { brandName } from '@/lib/brand';
import { supabase } from '@/integrations/supabase/client';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

function groupKey(label: string) {
  return `sidebar_group_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

const MIGRATION_FLAG = 'sidebar_groups_migrated_v2';

// One-time reset: tidigare användare kan ha "Insikter" kollapsad och tro
// att Statistik försvunnit. Återställ till öppen en gång.
if (typeof window !== 'undefined') {
  try {
    if (window.localStorage.getItem(MIGRATION_FLAG) !== '1') {
      if (window.localStorage.getItem('sidebar_group_insikter') === '0') {
        window.localStorage.removeItem('sidebar_group_insikter');
      }
      window.localStorage.setItem(MIGRATION_FLAG, '1');
    }
  } catch {
    /* ignore */
  }
}

function NavGroupCollapsible({
  labelKey, label, items, collapsed, isPremium, isAdmin, forceOpen,
}: { labelKey: string; label: string; items: NavItem[]; collapsed: boolean; isPremium: boolean; isAdmin: boolean; forceOpen: boolean }) {
  const { t } = useTranslation('nav');
  const storageKey = groupKey(labelKey);
  const [open, setOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const v = window.localStorage.getItem(storageKey);
    return v === null ? true : v === '1';
  });

  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  const handleChange = (v: boolean) => {
    setOpen(v);
    try { window.localStorage.setItem(storageKey, v ? '1' : '0'); } catch { /* ignore */ }
  };

  const visible = items.filter(item => !item.adminOnly || isAdmin);
  if (visible.length === 0) return null;

  const renderItems = (
    <SidebarMenu>
      {visible.map((item) => (
        <SidebarMenuItem key={item.titleKey}>
          <SidebarMenuButton asChild>
            <NavLink
              aria-label={item.premium && !isPremium ? t('plus_link', { label: t(item.titleKey) }) : t(item.titleKey)}
              title={collapsed ? t(item.titleKey) : undefined}
              to={item.url}
              end={item.url === '/app'}
              className="flex items-center gap-3 rounded-md px-3 text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
              activeClassName="bg-primary/10 font-semibold text-primary"
            >
              <item.icon className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && (
                <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-[13px]">
                  {t(item.titleKey)}
                  {item.premium && !isPremium && <small className="text-[11px] font-normal text-muted-foreground">Plus</small>}
                </span>
              )}
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

  if (collapsed) {
    return (
      <SidebarGroup>
        <SidebarGroupContent>{renderItems}</SidebarGroupContent>
      </SidebarGroup>
    );
  }

  return (
    <SidebarGroup>
      <Collapsible open={open} onOpenChange={handleChange}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="mt-2 flex min-h-8 w-full items-center justify-between gap-2 px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={open}
            title={open ? t('sidebar.hide_group', { label }) : t('sidebar.show_group', { label, count: visible.length })}
          >
            <SidebarGroupLabel className="p-0 m-0 h-auto text-inherit tracking-inherit">
              {label}
            </SidebarGroupLabel>
            <span className="flex items-center gap-1.5">
              {!open && (
                <span
                  className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary/15 text-primary text-[10px] font-semibold leading-none"
                  aria-label={t('sidebar.hidden_count', { count: visible.length })}
                >
                  {visible.length}
                </span>
              )}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />
            </span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarGroupContent>{renderItems}</SidebarGroupContent>
        </CollapsibleContent>
      </Collapsible>
    </SidebarGroup>
  );
}


export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme, setTheme } = useTheme();
  const { t } = useTranslation('nav');
  const isPremium = !!user?.is_premium;
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }).then(({ data }) => {
      setIsAdmin(!!data);
    });
  }, [user?.id]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <Sidebar collapsible="icon" className="hidden md:flex border-r border-sidebar-border bg-sidebar">
      <SidebarContent className="pt-5">
        <div className={collapsed ? 'flex justify-center pb-3' : 'px-5 pb-3'}>
          {collapsed ? (
            <Feather className="h-5 w-5 text-primary" aria-label={brandName()} role="img" />
          ) : (
            <span className="font-serif text-xl leading-none text-foreground">{brandName()}</span>
          )}
        </div>

        {navigationGroups.map((g) => {
          const groupActive = g.items.some(
            (item) => item.url === pathname || (item.url !== '/app' && pathname.startsWith(item.url)),
          );
          return (
            <NavGroupCollapsible
              key={g.labelKey}
              labelKey={g.labelKey}
              label={t(g.labelKey)}
              items={g.items}
              collapsed={collapsed}
              isPremium={isPremium}
              isAdmin={isAdmin}
              forceOpen={groupActive}
            />
          );
        })}
      </SidebarContent>

      <SidebarFooter className="space-y-2 border-t border-sidebar-border p-4 group-data-[collapsible=icon]:p-1">
        {!collapsed ? (
          <>
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{user?.name || t('sidebar.user_fallback')}</p>
                <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label={theme === 'dark' ? t('sidebar.theme_light') : t('sidebar.theme_dark')}
                title={theme === 'dark' ? t('sidebar.theme_light_short') : t('sidebar.theme_dark_short')}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2.5 text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/70 rounded-xl h-9"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
              {t('sign_out')}
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 mx-auto rounded-lg text-muted-foreground hover:text-foreground"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? t('sidebar.theme_light') : t('sidebar.theme_dark')}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

        )}
      </SidebarFooter>
    </Sidebar>
  );
}
