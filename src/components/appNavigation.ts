import {
  Home, Egg, Bird, Coins, BarChart3, Settings, Package, Bell, ClipboardCheck, Crown,
  Shield, Bot, CalendarDays, Users, ReceiptText, Newspaper, CloudSun, Stethoscope,
  Heart, Boxes, FileText, Tag, PieChart, ShoppingBag, BookOpen, type LucideIcon,
} from 'lucide-react';

export type NavItem = { titleKey: string; url: string; icon: LucideIcon; premium?: boolean; adminOnly?: boolean };
type NavGroup = { labelKey: string; items: NavItem[] };

export const navigationGroups: NavGroup[] = [
  {
    labelKey: 'groups.daily',
    items: [
      { titleKey: 'dashboard', url: '/app', icon: Home },
      { titleKey: 'log_eggs', url: '/app/eggs', icon: Egg },
      { titleKey: 'diary', url: '/app/dagbok', icon: BookOpen },
      { titleKey: 'tasks', url: '/app/tasks', icon: ClipboardCheck },
      { titleKey: 'reminders', url: '/app/reminders', icon: Bell },
      { titleKey: 'calendar', url: '/app/calendar', icon: CalendarDays },
    ],
  },
  {
    labelKey: 'groups.flock',
    items: [
      { titleKey: 'hens', url: '/app/hens', icon: Bird },
      { titleKey: 'health_log', url: '/app/halsa', icon: Stethoscope },
      { titleKey: 'breeding', url: '/app/avel', icon: Heart, premium: true },
      { titleKey: 'weather', url: '/app/weather', icon: CloudSun, premium: true },
    ],
  },
  {
    labelKey: 'groups.economy',
    items: [
      { titleKey: 'feed', url: '/app/feed', icon: Package, premium: true },
      { titleKey: 'inventory', url: '/app/lager', icon: Boxes, premium: true },
      { titleKey: 'finance', url: '/app/finance', icon: Coins, premium: true },
      { titleKey: 'marketplace', url: '/app/marknad/mina', icon: Tag },
      { titleKey: 'agda_shop', url: '/app/egg-sales', icon: ReceiptText, premium: true },
    ],
  },
  {
    labelKey: 'groups.insights',
    items: [
      { titleKey: 'overview', url: '/app/overview', icon: PieChart },
      { titleKey: 'statistics', url: '/app/statistics', icon: BarChart3, premium: true },
      { titleKey: 'reports', url: '/app/rapporter', icon: FileText, premium: true },
      { titleKey: 'agda_ai', url: '/app/agda', icon: Bot, premium: true },
      { titleKey: 'news', url: '/app/news', icon: Newspaper },
    ],
  },
  {
    labelKey: 'groups.other',
    items: [
      { titleKey: 'community', url: '/app/community', icon: Users },
      { titleKey: 'premium', url: '/app/premium', icon: Crown },
      { titleKey: 'settings', url: '/app/settings', icon: Settings },
      { titleKey: 'butik', url: '/app/butik', icon: ShoppingBag, adminOnly: true },
      { titleKey: 'admin', url: '/app/admin', icon: Shield, adminOnly: true },
    ],
  },
];
