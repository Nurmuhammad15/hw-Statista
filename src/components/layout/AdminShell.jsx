import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Dropdown, Icon } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { getTheme, toggleTheme } from '../../lib/theme';

const NAV = [
  { to: '/admin', label: 'Overview', icon: 'home', end: true },
  { to: '/admin/settings', label: 'Security', icon: 'lock' },
];

export default function AdminShell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(getTheme());
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Link to="/admin" className="brand">
          <Icon name="grad" size={34} />
          <span>Statista<small>Administration</small></span>
        </Link>
        {NAV.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon name={it.icon} size={21} />{it.label}
          </NavLink>
        ))}
      </aside>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />
      <div className="main">
        <header className="topbar">
          <Button variant="ghost" icon="menu" className="hamburger" onClick={() => setOpen(true)} aria-label="Menu" />
          <div className="grow" />
          <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => setTheme(toggleTheme())} aria-label="Toggle theme" />
          <Dropdown trigger={
            <button type="button" className="userbtn">
              <Avatar name={user.name} size="sm" /><span className="nm">{user.name}</span><Icon name="chevronDown" size={16} />
            </button>}>
            <div className="small muted" style={{ padding: '8px 12px' }}>Administrator</div>
            <button type="button" onClick={() => nav('/admin/settings')}><Icon name="settings" size={18} />Security</button>
            <button type="button" onClick={() => { logout(); nav('/'); }}><Icon name="logout" size={18} />Log out</button>
          </Dropdown>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
