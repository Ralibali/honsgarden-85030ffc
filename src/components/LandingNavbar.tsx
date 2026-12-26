import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

const navLinks = [
  { label: 'Verktyg', href: '/verktyg' },
  { label: 'Blogg & guider', href: '/blogg' },
  { label: 'Funktioner', href: '/#funktioner' },
  { label: 'Äggkalkylator', href: '/verktyg/aggkalkylator' },
  { label: 'Marknad', href: '/marknad' },
  { label: 'Priser', href: '/priser' },
];

const homeLinks = [
  { label: 'Verktyg', href: '/verktyg' },
  { label: 'Funktioner', href: '/#funktioner' },
  { label: 'Agdas äggbod', href: '/salja-agg' },
  { label: 'Priser', href: '/priser' },
  { label: 'Blogg & guider', href: '/blogg' },
];

export function HomeBrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 13c0-3.5 2.5-6 6-6 2.5 0 4.5 1.5 5.5 3.5L19 10l-1 2.5c0 3-2.5 5.5-6 5.5-4 0-7-2-7-5z" />
      <path d="M9 12.5c1.5 0 3 .8 3.5 2M5 12l-2-2.5M5.5 10.5L4 7.5" />
      <circle cx="14.5" cy="10.5" r="0.6" fill="currentColor" />
      <ellipse cx="11.5" cy="20.5" rx="2" ry="1.4" />
    </svg>
  );
}

function trackNavbarCta() {
  void import('@/lib/analytics').then(({ trackEvent }) =>
    trackEvent('CTA Register Clicked', { source: 'landing_navbar' }),
  );
}

export default function LandingNavbar() {
  const { pathname, hash } = useLocation();
  const isHome = pathname === '/';
  const primaryLinks = isHome ? homeLinks : navLinks;
  const mobileLinks = isHome
    ? [
      { label: 'Prova här', href: '/#prova-honsgarden' },
      { label: 'Prova demoflocken', href: '/demo' },
      ...homeLinks,
      ...navLinks.filter((link) => !homeLinks.some((primary) => primary.href === link.href)),
    ]
    : navLinks;
  const menu = useRef<HTMLDetailsElement>(null);
  const toggle = useRef<HTMLElement>(null);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  useEffect(() => {
    function closeOnOutsidePress(event: PointerEvent) {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) closeMenu();
    }
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, []);

  function renderLinks(links = primaryLinks) {
    return links.map(({ href, label }) => {
      const exact = href === pathname || href === pathname + hash;
      const section = pathname.startsWith(href + '/') || (href === '/#funktioner' && pathname.startsWith('/funktioner/'));
      return (
        <a
          key={href}
          href={href}
          onClick={closeMenu}
          aria-current={exact ? 'page' : section ? 'location' : undefined}
          className="flex min-h-11 items-center font-medium decoration-2 underline-offset-4 hover:underline aria-[current]:underline"
        >
          {label}
        </a>
      );
    });
  }

  return (
    <nav
      aria-label="Huvudnavigation"
      className={`fixed inset-x-0 top-0 z-50 border-b border-[#00372d]/15 bg-[#faf4ed] text-[#00372d]${isHome ? ' hg-home-nav' : ''}`}
    >
      <div className="hg-home-nav__inner mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <a href="/" className="hg-home-nav__brand inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap font-serif text-xl tracking-tight sm:text-[1.7rem]">
          {isHome ? <HomeBrandMark /> : <img src="/favicon.png" width="24" height="24" alt="" className="rounded-md" />}
          Hönsgården
        </a>

        <div className="hg-home-nav__links hidden items-center gap-5 text-sm lg:flex xl:gap-7">
          {renderLinks()}
        </div>

        <div className="hg-home-nav__actions flex shrink-0 items-center gap-1 text-[13px] font-medium sm:gap-3 sm:text-sm">
          <a href="/login?mode=login" className="hg-home-nav__login inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2 hover:underline underline-offset-4">Logga in</a>
          {!isHome && <a
            href="/login?mode=register"
            onClick={trackNavbarCta}
            className="hidden min-h-11 items-center rounded-full bg-[#00372d] px-5 font-semibold text-white hover:bg-[#175548] lg:inline-flex"
          >
            Kom igång gratis
          </a>}

          <details
            ref={menu}
            className="group lg:hidden"
            onBlur={(event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenu();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && menu.current?.open) {
                event.preventDefault();
                closeMenu();
                toggle.current?.focus();
              }
            }}
          >
            <summary ref={toggle} className="hg-home-nav__toggle flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#00372d] px-3 font-semibold text-white hover:bg-[#175548] [&::-webkit-details-marker]:hidden">
              <Menu className="size-4 group-open:hidden" aria-hidden="true" />
              <X className="hidden size-4 group-open:block" aria-hidden="true" />
              <span className={isHome ? 'sr-only sm:not-sr-only' : undefined}>Meny</span>
            </summary>
            <div className="hg-home-nav__panel absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-y border-[#00372d]/20 bg-[#faf4ed] shadow-md">
              <div className="hg-home-nav__menu-links mx-auto grid max-w-6xl px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
                {renderLinks(mobileLinks)}
                <a
                  href="/login?mode=register"
                  onClick={() => { closeMenu(); trackNavbarCta(); }}
                  className="hg-home-nav__signup mt-2 flex min-h-11 items-center justify-center rounded-full bg-[#00372d] px-5 font-semibold text-white hover:bg-[#175548]"
                >
                  {isHome ? 'Skapa konto gratis' : 'Kom igång gratis'}
                </a>
              </div>
            </div>
          </details>
        </div>
      </div>
    </nav>
  );
}
