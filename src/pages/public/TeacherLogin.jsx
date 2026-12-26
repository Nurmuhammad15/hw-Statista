import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button, Field, Icon, PasswordInput } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';

export default function TeacherLogin() {
  const { user, loginTeacher } = useAuth();
  const nav = useNavigate();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user?.role === 'teacher') return <Navigate to="/teacher" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try { await loginTeacher(login.trim(), password); nav('/teacher', { replace: true }); }
    catch (err) { setError(err.message); setPassword(''); } finally { setBusy(false); }
  };

  return (
    <div className="join-page">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <Button onClick={() => nav('/')}><Icon name="arrowLeft" size={16} />Home</Button>
      </header>
      <div className="join-card card">
        <span className="join-ico"><Icon name="user" size={34} /></span>
        <h1>Teacher <em>dashboard</em></h1>
        <p className="muted center">Manage your groups, lessons and homework</p>
        <form onSubmit={submit} className="col gap-lg mt">
          <Field label="Username" icon="user">{(id) => <input id={id} className="input" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" required />}</Field>
          <Field label="Password" icon="lock">{(id) => <PasswordInput id={id} className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />}</Field>
          {error && <p className="err" role="alert">{error}</p>}
          <Button type="submit" variant="primary" size="lg" block loading={busy}>Sign in</Button>
        </form>
      </div>
    </div>
  );
}
