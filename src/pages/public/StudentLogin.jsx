import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button, Field, Icon, PasswordInput } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';

/** Student sign-in: username + password created by the teacher. */
export default function StudentLogin() {
  const { user, loginStudent } = useAuth();
  const nav = useNavigate();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await loginStudent(login.trim(), password);
      nav('/app', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (user?.role === 'student') return <Navigate to="/app" replace />;

  return (
    <div className="join-page">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <Button onClick={() => nav('/')}><Icon name="arrowLeft" size={16} />Home</Button>
      </header>
      <div className="join-card card">
        <span className="join-ico"><Icon name="grad" size={34} /></span>
        <h1>Student <em>sign in</em></h1>
        <p className="muted center">Use the username and password your teacher gave you</p>
        <form onSubmit={submit} className="col gap-lg mt">
          <Field label="Username" icon="user">
            {(id) => <div className="input-icon"><Icon name="user" size={18} /><input id={id} className="input" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Your username" autoComplete="username" autoCapitalize="none" maxLength={60} required /></div>}
          </Field>
          <Field label="Password" icon="lock">
            {(id) => <div className="input-icon"><Icon name="lock" size={18} /><PasswordInput id={id} className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" autoComplete="current-password" maxLength={200} required /></div>}
          </Field>
          {error && <p className="err" role="alert">{error}</p>}
          <Button type="submit" variant="primary" size="lg" block loading={busy}><Icon name="arrowRight" size={18} />Sign in</Button>
        </form>
        <p className="muted small center mt">Don&apos;t have an account? Ask your teacher to add you to a group.</p>
      </div>
    </div>
  );
}
