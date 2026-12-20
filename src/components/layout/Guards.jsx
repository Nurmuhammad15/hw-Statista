import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PageLoader } from '../ui';

/** role='student' | 'teacher' — boshqa rol kirsa, o'z kabinetiga qaytariladi. */
export function RequireRole({ role }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <PageLoader />;
  if (!user) {
    const to = role === 'admin' ? '/admin/login' : role === 'teacher' ? '/teacher/login' : '/login';
    return <Navigate to={to} replace state={{ from: loc.pathname }} />;
  }
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return <Outlet />;
}

export const homeFor = (user) => (user ? ({ admin: '/admin', teacher: '/teacher' }[user.role] || '/app') : '/');
