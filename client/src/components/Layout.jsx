// Layout.jsx — the frame around every screen: top bar, "test mode" notice, bottom tabs.
import { NavLink, Outlet, useLocation } from 'react-router';
import { useEffect } from 'react';
import { HomeIcon, PeopleIcon, UploadIcon, MessageIcon, SettingsIcon } from './Icons.jsx';
import { useApi } from '../hooks.js';

const TABS = [
  { to: '/', label: 'Home', icon: HomeIcon, title: 'Birthdays' },
  { to: '/people', label: 'People', icon: PeopleIcon, title: 'People' },
  { to: '/upload', label: 'Upload', icon: UploadIcon, title: 'Upload data' },
  { to: '/messages', label: 'Log', icon: MessageIcon, title: 'Message log' },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, title: 'Settings' },
];

export default function Layout() {
  const location = useLocation();
  const current = TABS.find((t) => (t.to === '/' ? location.pathname === '/' : location.pathname.startsWith(t.to))) || TABS[0];
  const settings = useApi('/settings');

  useEffect(() => {
    document.title = `${current.title} · Birthday Wishes`;
    window.scrollTo(0, 0);
  }, [current]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div>
            <div className="topbar-kicker">वाढदिवस शुभेच्छा · Dr. Annadate</div>
            <h1 className="topbar-title">{current.title}</h1>
          </div>
        </div>
      </header>

      {settings.data?.dryRun && (
        <div className="test-banner" role="note">
          <strong>Test mode (DRY_RUN)</strong> — messages are only logged, nothing is sent on WhatsApp.
        </div>
      )}

      <main className="content">
        <Outlet />
      </main>

      <nav className="tabbar" aria-label="Main">
        {TABS.map(({ to, label, icon: TabIcon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `tab${isActive ? ' tab-active' : ''}`}>
            <TabIcon size={24} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
