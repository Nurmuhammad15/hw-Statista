import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PageLoader } from '../ui';

/** role='student' | 'teacher' — boshqa rol kirsa, o'z kabinetiga qaytariladi. */
export function RequireRole({ role }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <PageLoader />;
  if (!user) {
    const to = role === 'teacher' ? '/teacher/login' : `/join${loc.state?.code ? `?code=${loc.state.code}` : ''}`;
    return <Navigate to={to} replace state={{ from: loc.pathname }} />;
  }
  if (user.role !== role) return <Navigate to={user.role === 'teacher' ? '/teacher' : '/app'} replace />;
  return <Outlet />;
}

export const homeFor = (user) => (user ? (user.role === 'teacher' ? '/teacher' : '/app') : '/');
