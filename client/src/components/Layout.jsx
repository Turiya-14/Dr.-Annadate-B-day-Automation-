// Layout.jsx — the frame around every screen: the page itself + the frosted tab bar.
import { NavLink, Outlet, useLocation } from 'react-router';
import { useEffect, useMemo } from 'react';
import { HomeIcon, PeopleIcon, UploadIcon, LogIcon, GearIcon } from './Icons.jsx';
import { AppInfoContext } from './PageHeader.jsx';
import { useApi } from '../hooks.js';

const TABS = [
  { to: '/', label: 'Today', icon: HomeIcon, title: 'Birthdays' },
  { to: '/people', label: 'People', icon: PeopleIcon, title: 'People' },
  { to: '/upload', label: 'Upload', icon: UploadIcon, title: 'Upload' },
  { to: '/messages', label: 'Log', icon: LogIcon, title: 'Message Log' },
  { to: '/settings', label: 'Settings', icon: GearIcon, title: 'Settings' },
];

export default function Layout() {
  const location = useLocation();
  const current = TABS.find((t) => (t.to === '/' ? location.pathname === '/' : location.pathname.startsWith(t.to))) || TABS[0];
  const settings = useApi('/settings');
  const appInfo = useMemo(() => ({ dryRun: Boolean(settings.data?.dryRun) }), [settings.data]);

  useEffect(() => {
    document.title = `${current.title} · Birthday Wishes`;
    window.scrollTo(0, 0);
  }, [current]);

  return (
    <AppInfoContext.Provider value={appInfo}>
      <div className="app">
        <main className="page">
          <Outlet />
        </main>

        <nav className="tabbar" aria-label="Main">
          <div className="tabbar-inner">
            {TABS.map(({ to, label, icon: TabIcon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `tab${isActive ? ' tab-active' : ''}`}>
                <TabIcon size={26} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </AppInfoContext.Provider>
  );
}
