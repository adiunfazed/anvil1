import { Crown, House, Settings, Users, WifiOff, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useOnline, useReadyApp } from '../app/AppState';
import { DEMO_MODE, PRODUCT_NAME } from '../config';
import { useUsageTracker } from '../app/useUsageTracker';
import { Nova } from '../nova/Nova';
import { AppTour } from '../nova/NovaTour';
import { BrandMark } from './Brand';
import { CompactTitle } from './CompactTitle';
import { initials } from './ui';

const NAV: { to: string; label: string; short: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Home', short: 'Home', icon: House, end: true },
  { to: '/customers', label: 'Customers', short: 'Customers', icon: Users },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, shop, session } = useReadyApp();
  const online = useOnline();
  useUsageTracker();
  // The Host tab exists only for the host account.
  const nav = session.isAdmin ? [...NAV.slice(0, 2), { to: '/host', label: 'Host', short: 'Host', icon: Crown }, NAV[2]] : NAV;

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {DEMO_MODE && <div className="banner banner--demo">Demo — sample data, nothing is saved</div>}
      {!online && (
        <div className="banner banner--offline" role="status">
          <WifiOff size={15} aria-hidden="true" />
          Offline — changes will sync later
        </div>
      )}
      <div className="shell">
        <aside className="sidebar" aria-label="Main">
          <Link to="/" className="brand">
            <BrandMark size={30} />
            {PRODUCT_NAME}
          </Link>
          <nav className="nav" aria-label="Primary">
            {nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="nav__item" data-tour={`nav-${label.toLowerCase()}`}>
                <Icon size={19} strokeWidth={2.1} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <Link to="/settings" className="sidebar__account">
            <span className="avatar" aria-hidden="true">
              {initials(user.ownerName)}
            </span>
            <span className="sidebar__account-text">
              <span style={{ fontSize: 15, fontWeight: 600 }}>{user.ownerName}</span>
              <span className="subtle" style={{ fontSize: 13 }}>
                {shop.shopName}
              </span>
            </span>
          </Link>
        </aside>

        <main id="main" className="main" tabIndex={-1}>
          {children}
        </main>

        <nav className="tabbar" aria-label="Primary">
          {nav.map(({ to, short, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="tabbar__item" data-tour={`nav-${short.toLowerCase()}`}>
              <Icon size={24} strokeWidth={2} aria-hidden="true" />
              {short}
            </NavLink>
          ))}
        </nav>
      </div>
      <CompactTitle />
      <Nova />
      <AppTour />
    </>
  );
}
