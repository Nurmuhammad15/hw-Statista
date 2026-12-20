import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button, Field, Icon } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';

export default function AdminLogin() {
  const { user, loginAdmin } = useAuth();
  const nav = useNavigate();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user?.role === 'admin') return <Navigate to="/admin" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await loginAdmin(login.trim(), password, code);
      nav('/admin', { replace: true });
    } catch (err) {
      setError(err.message); setPassword(''); setCode('');
    } finally { setBusy(false); }
  };

  return (
    <div className="join-page">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <Button onClick={() => nav('/')}><Icon name="arrowLeft" size={16} />Home</Button>
      </header>
      <div className="join-card card">
        <span className="join-ico"><Icon name="lock" size={34} /></span>
        <h1>Admin <em>panel</em></h1>
        <p className="muted center">Administrators only</p>
        <form onSubmit={submit} className="col gap-lg mt" autoComplete="off">
          <Field label="Username" icon="user">{(id) => <input id={id} className="input" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" required />}</Field>
          <Field label="Password" icon="lock">{(id) => <input id={id} className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />}</Field>
          <Field label="6-digit code from your authenticator app" icon="lock">{(id) => <input id={id} className="input mono" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={6} required />}</Field>
          {error && <p className="err" role="alert">{error}</p>}
          <Button type="submit" variant="primary" size="lg" block loading={busy}>Sign in</Button>
        </form>
      </div>
    </div>
  );
}
