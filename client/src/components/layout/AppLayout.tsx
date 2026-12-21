import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, CalendarDays, Home as HomeIcon, Settings as SettingsIcon, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ReminderScheduler from '../ReminderScheduler';

const NAV = [
  { to: '/', label: 'Home', icon: HomeIcon, end: true },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/money', label: 'Money', icon: Wallet },
  { to: '/statistics', label: 'Stats', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

function Brand() {
  return (
    <div className="brand">
      <img src="/logo.svg" alt="" className="brand-logo" />
      <div>
        <div className="brand-name">Moneypline</div>
        <div className="brand-tag">Discipline &amp; Money</div>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  const location = useLocation();

  return (
    <div className="app-shell">
      <ReminderScheduler />
      <aside className="sidebar">
        <Brand />
        <nav className="sidebar-nav">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <NavLink to="/settings" className="sidebar-user">
          <div className="avatar">{user?.name?.[0]?.toUpperCase() || 'U'}</div>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{user?.name}</span>
            <span className="sidebar-user-email">{user?.email}</span>
          </div>
        </NavLink>
      </aside>

      <div className="app-main">
        <header className="mobile-header">
          <Brand />
          <NavLink to="/settings" className="avatar avatar-sm">
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </NavLink>
        </header>

        <main className="page" key={location.pathname}>
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
            <Icon size={22} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
