import { Suspense } from 'react';
import { NavLink, Outlet, useNavigation } from 'react-router';
import { CalendarDays, Leaf, LogOut, MapPin, Sprout, Sun, UserCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { logoutUrl } from '../api/client';
import { useMe } from '../api/hooks/useProfile';
import { PageSkeleton } from './Skeleton';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

// Daily use first. Species and Locations are set-up screens visited rarely, so
// on phones they live on the Profile page and the tab bar keeps four wide tabs.
const DAILY: NavItem[] = [
  { to: '/', label: 'Today', icon: Sun },
  { to: '/plants', label: 'Plants', icon: Leaf },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
];
const LIBRARY: NavItem[] = [
  { to: '/species', label: 'Species', icon: Sprout },
  { to: '/locations', label: 'Locations', icon: MapPin },
];
const PROFILE: NavItem = { to: '/profile', label: 'Profile', icon: UserCircle };
const MOBILE_TABS = [...DAILY, PROFILE];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="leaf flex h-8 w-8 items-center justify-center bg-fern text-on-fern">
        <Leaf className="h-4 w-4" />
      </span>
      <span className="font-display text-2xl">Green Thumb</span>
    </div>
  );
}

function SidebarLink({ to, label, icon: Icon }: NavItem) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-full px-3 py-2 text-[0.95rem] font-medium transition-colors ${
          isActive ? 'bg-fern-soft text-fern' : 'text-muted hover:bg-sunken hover:text-ink'
        }`
      }
    >
      <Icon className="h-[1.125rem] w-[1.125rem]" />
      {label}
    </NavLink>
  );
}

export function Layout() {
  // App renders the router only after this query succeeded, so it's cached.
  const { data: user } = useMe();
  // Lazy route chunks load before the new page renders; show that something
  // is happening instead of a seemingly ignored click.
  const navigating = useNavigation().state === 'loading';

  return (
    // min-h-dvh, not min-h-screen: on phones 100vh is the height with the
    // browser toolbar hidden, so the page overflowed the visible area and the
    // fixed bottom nav jumped around as the toolbar slid in and out.
    <div className="flex min-h-dvh flex-col bg-canvas text-ink md:flex-row">
      {navigating && (
        <div role="progressbar" aria-label="Loading page" className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-fern" />
      )}

      {/* Desktop sidebar: sits on the canvas itself, so the page's sections are
          the only raised surfaces. */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col px-4 py-6 md:flex">
        <div className="px-2">
          <Brand />
        </div>
        <nav aria-label="Sidebar" className="mt-8 flex flex-1 flex-col gap-1">
          {DAILY.map((item) => (
            <SidebarLink key={item.to} {...item} />
          ))}
          <div className="mx-3 my-3 border-t border-line" />
          {LIBRARY.map((item) => (
            <SidebarLink key={item.to} {...item} />
          ))}
        </nav>
        <div className="flex flex-col gap-1 border-t border-line pt-4">
          <SidebarLink {...PROFILE} />
          <div className="flex items-center justify-between gap-2 px-3 pt-2">
            <p className="truncate text-sm text-muted">{user?.display_name}</p>
            <a href={logoutUrl()} aria-label="Sign out" title="Sign out" className="btn-icon h-8 w-8">
              <LogOut className="h-4 w-4" />
            </a>
          </div>
        </div>
      </aside>

      {/* The document is the only scroll container (a nested one confuses mobile
          browsers' handling of fixed elements). The bottom padding keeps content
          clear of the fixed nav, including its safe-area padding. */}
      <main className="min-w-0 flex-1 px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-10 md:py-10">
        {/* Loaders have usually filled the cache, so this rarely shows; it
            catches a page suspending on data its loader didn't await. */}
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Mobile bottom nav: thumb-reachable tab bar standing in for the sidebar. */}
      {/* Padded by the safe-area inset so tabs clear the iPhone home indicator. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {MOBILE_TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-xs font-medium ${
                isActive ? 'text-fern' : 'text-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`leaf flex h-8 w-12 items-center justify-center ${isActive ? 'bg-fern-soft' : ''}`}>
                  <Icon className="h-5 w-5" />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
