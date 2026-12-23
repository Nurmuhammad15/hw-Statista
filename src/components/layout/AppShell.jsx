import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Dropdown, Icon } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';
import { getTheme, toggleTheme } from '../../lib/theme';
import { groupLabel } from '../../lib/format';

const STUDENT_NAV = [
  { to: '/app', label: 'Home', icon: 'home', end: true },
  { to: '/app/lessons', label: 'Live lessons', icon: 'video' },
  { to: '/app/homework', label: 'Homework', icon: 'clipboard' },
  { to: '/app/progress', label: 'Progress', icon: 'chart' },
  { to: '/app/leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { to: '/app/notifications', label: 'Notifications', icon: 'bell', badge: true },
  { to: '/app/settings', label: 'Settings', icon: 'settings' },
];
const TEACHER_NAV = [
  { to: '/teacher', label: 'Home', icon: 'home', end: true },
  { to: '/teacher/groups', label: 'My groups', icon: 'users' },
  { to: '/teacher/lessons', label: 'Live lessons', icon: 'video' },
  { to: '/teacher/homework', label: 'Homework', icon: 'clipboard' },
  { to: '/teacher/analytics', label: 'Analytics', icon: 'chart' },
  { to: '/teacher/settings', label: 'Settings', icon: 'settings' },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(getTheme());
  const isTeacher = user.role === 'teacher';
  const items = isTeacher ? TEACHER_NAV : STUDENT_NAV;

  // Bildirishnomalar soni (faqat o'quvchi uchun, har 60 soniyada)
  const notif = useAsync(() => (isTeacher ? Promise.resolve({ unread: 0 }) : api.get('progress', 'notifications')), [isTeacher, loc.pathname], { interval: 60000 });
  const unread = notif.data?.unread || 0;

  useEffect(() => { setOpen(false); }, [loc.pathname]);
  // Mobil menyu ochiq bo'lsa: Escape yopadi, orqa fon aylanmaydi.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Link to={isTeacher ? '/teacher' : '/app'} className="brand">
          <Icon name="grad" size={34} />
          <span>Statista<small>{isTeacher ? 'IELTS Teaching Platform' : 'IELTS Learning Platform'}</small></span>
        </Link>
        <Button variant="ghost" icon="x" className="drawer-close" onClick={() => setOpen(false)} aria-label="Close menu" />
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon name={it.icon} size={21} />{it.label}
            {it.badge && unread > 0 && <span className="nav-badge">{unread}</span>}
          </NavLink>
        ))}
        <div className="side-promo">
          <b>{isTeacher ? 'Teach. Inspire.' : 'Keep going!'}</b>
          <span className="muted small">{isTeacher ? 'Making IELTS easier, together.' : "You're doing great on your IELTS journey."}</span>
          <Icon name="trophy" size={64} className="trophy" strokeWidth={1.2} style={{ color: '#f5b83d' }} />
        </div>
      </aside>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <Button variant="ghost" icon="menu" className="hamburger" onClick={() => setOpen(true)} aria-label="Menu" aria-expanded={open} />
          <div className="search input-icon">
            <Icon name="search" size={18} />
            <input className="input" placeholder={isTeacher ? 'Search groups, students...' : 'Search lessons, homework...'} aria-label="Search" />
          </div>
          <div className="grow" />
          <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => setTheme(toggleTheme())} aria-label="Toggle theme" />
          {!isTeacher && (
            <Button variant="ghost" className="bell" onClick={() => nav('/app/notifications')} aria-label="Notifications">
              <Icon name="bell" size={22} />{unread > 0 && <i>{unread}</i>}
            </Button>
          )}
          <Dropdown trigger={
            <button type="button" className="userbtn">
              <Avatar name={user.name} size="sm" /><span className="nm">{user.name}</span><Icon name="chevronDown" size={16} />
            </button>}>
            <div className="small muted" style={{ padding: '8px 12px' }}>
              {isTeacher ? 'Teacher' : groupLabel({ name: user.groupName, section: user.groupSection })}
            </div>
            <button type="button" onClick={() => nav(isTeacher ? '/teacher/settings' : '/app/settings')}><Icon name="settings" size={18} />Settings</button>
            <button type="button" onClick={() => { logout(); nav('/'); }}><Icon name="logout" size={18} />Log out</button>
          </Dropdown>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
