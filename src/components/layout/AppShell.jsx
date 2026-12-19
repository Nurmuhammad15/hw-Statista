import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Dropdown, Icon } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../lib/api';
import { getTheme, toggleTheme } from '../../lib/theme';
import { groupLabel } from '../../lib/format';

const STUDENT_NAV = [
  { to: '/app', label: 'Bosh sahifa', icon: 'home', end: true },
  { to: '/app/lessons', label: 'Jonli darslar', icon: 'video' },
  { to: '/app/homework', label: 'Uy vazifalari', icon: 'clipboard' },
  { to: '/app/progress', label: 'Progress', icon: 'chart' },
  { to: '/app/leaderboard', label: 'Reyting', icon: 'trophy' },
  { to: '/app/notifications', label: 'Bildirishnomalar', icon: 'bell', badge: true },
  { to: '/app/settings', label: 'Sozlamalar', icon: 'settings' },
];
const TEACHER_NAV = [
  { to: '/teacher', label: 'Bosh sahifa', icon: 'home', end: true },
  { to: '/teacher/groups', label: 'Guruhlarim', icon: 'users' },
  { to: '/teacher/lessons', label: 'Jonli darslar', icon: 'video' },
  { to: '/teacher/homework', label: 'Uy vazifalari', icon: 'clipboard' },
  { to: '/teacher/analytics', label: 'Analitika', icon: 'chart' },
  { to: '/teacher/settings', label: 'Sozlamalar', icon: 'settings' },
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

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Link to={isTeacher ? '/teacher' : '/app'} className="brand">
          <Icon name="grad" size={34} />
          <span>Statista<small>{isTeacher ? 'IELTS Teaching Platform' : 'IELTS Learning Platform'}</small></span>
        </Link>
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon name={it.icon} size={21} />{it.label}
            {it.badge && unread > 0 && <span className="nav-badge">{unread}</span>}
          </NavLink>
        ))}
        <div className="side-promo">
          <b>{isTeacher ? "O'rgat. Ilhomlantir." : 'Davom eting!'}</b>
          <span className="muted small">{isTeacher ? "IELTS'ni birgalikda osonlashtiramiz." : "IELTS yo'lida yaxshi ketyapsiz."}</span>
          <Icon name="trophy" size={64} className="trophy" strokeWidth={1.2} style={{ color: '#f5b83d' }} />
        </div>
      </aside>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <Button variant="ghost" icon="menu" className="hamburger" onClick={() => setOpen(true)} aria-label="Menyu" />
          <div className="search input-icon">
            <Icon name="search" size={18} />
            <input className="input" placeholder={isTeacher ? "Guruh, o'quvchi qidirish..." : 'Dars, uy vazifasi qidirish...'} aria-label="Qidirish" />
          </div>
          <div className="grow" />
          <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => setTheme(toggleTheme())} aria-label="Mavzuni almashtirish" />
          {!isTeacher && (
            <Button variant="ghost" className="bell" onClick={() => nav('/app/notifications')} aria-label="Bildirishnomalar">
              <Icon name="bell" size={22} />{unread > 0 && <i>{unread}</i>}
            </Button>
          )}
          <Dropdown trigger={
            <button type="button" className="userbtn">
              <Avatar name={user.name} size="sm" /><span className="nm">{user.name}</span><Icon name="chevronDown" size={16} />
            </button>}>
            <div className="small muted" style={{ padding: '8px 12px' }}>
              {isTeacher ? 'Ustoz' : groupLabel({ name: user.groupName, section: user.groupSection })}
            </div>
            <button type="button" onClick={() => nav(isTeacher ? '/teacher/settings' : '/app/settings')}><Icon name="settings" size={18} />Sozlamalar</button>
            <button type="button" onClick={() => { logout(); nav('/'); }}><Icon name="logout" size={18} />Chiqish</button>
          </Dropdown>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
