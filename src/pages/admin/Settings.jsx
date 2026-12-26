import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Field, Segmented, PasswordInput } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { applyTheme, getTheme } from '../../lib/theme';

export default function AdminSettings() {
  const { user, logout, addAdminPasskey } = useAuth();
  const nav = useNavigate();
  const [theme, setTheme] = useState(getTheme());
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState('');
  const [passkeySuccess, setPasskeySuccess] = useState(false);
  const [imp, setImp] = useState({ school: 'Result School', name: 'Mr.Abbos', login: 'Teacher1', password: '' });
  const [impBusy, setImpBusy] = useState(false);
  const [impError, setImpError] = useState('');
  const [impResult, setImpResult] = useState(null);

  const runImport = async (e) => {
    e.preventDefault();
    setImpError(''); setImpResult(null); setImpBusy(true);
    try {
      setImpResult(await api.post('admin', 'legacy-import', imp));
      setImp((v) => ({ ...v, password: '' }));
    } catch (error) {
      setImpError(error.message);
    } finally {
      setImpBusy(false);
    }
  };

  const addBackupPasskey = async () => {
    setPasskeyError('');
    setPasskeySuccess(false);
    setPasskeyBusy(true);
    try {
      await addAdminPasskey();
      setPasskeySuccess(true);
    } catch (error) {
      setPasskeyError(error.message);
    } finally {
      setPasskeyBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Security</h1><p>How the administrator account is protected</p></div></div>
      <div className="grid two">
        <Card title="Protection" icon="lock">
          <div className="col gap-lg">
            <div className="row between"><span>Password</span><Badge color="green">Stored on the server only</Badge></div>
            <div className="row between"><span>Passkey verification</span><Badge color="green">Every 7 days per browser</Badge></div>
            <div className="row between"><span>Trusted browser</span><Badge color="blue">Password required</Badge></div>
            <div className="row between"><span>Failed sign-ins</span><Badge color="green">Locked after 5 attempts</Badge></div>
            <div className="row between"><span>Session length</span><Badge color="blue">4 hours</Badge></div>
            <p className="muted small">After passkey verification, this browser receives a protected 7-day trust cookie. During that period, each sign-in still requires your username and password. A different browser or an expired cookie requires passkey verification again. Public passkey keys are stored in the application database; private keys remain with your device or passkey provider.</p>
          </div>
        </Card>
        <div className="col gap-lg">
          <Card title="Passkeys" icon="lock">
            <div className="col gap">
              <p className="muted small">Add a second passkey on another device so you can still sign in if your primary device is unavailable.</p>
              {passkeyError && <p className="err" role="alert">{passkeyError}</p>}
              {passkeySuccess && <p className="muted small" role="status">Backup passkey added.</p>}
              <div><Button variant="primary" loading={passkeyBusy} onClick={addBackupPasskey}>Add backup passkey</Button></div>
            </div>
          </Card>
          <Card title="Import old data" icon="settings">
            <form onSubmit={runImport} className="col gap" autoComplete="off">
              <p className="muted small">Creates the school and teacher if they do not exist, then copies all groups, students, attendance and submissions from the previous app under this teacher. Safe to repeat; the old tables are never changed.</p>
              <Field label="School">{(id) => <input id={id} className="input" value={imp.school} onChange={(e) => setImp({ ...imp, school: e.target.value })} required />}</Field>
              <Field label="Teacher name">{(id) => <input id={id} className="input" value={imp.name} onChange={(e) => setImp({ ...imp, name: e.target.value })} required />}</Field>
              <Field label="Teacher username">{(id) => <input id={id} className="input" value={imp.login} onChange={(e) => setImp({ ...imp, login: e.target.value })} autoCapitalize="none" required />}</Field>
              <Field label="Teacher password (min 8 characters, used only if the teacher is new)">{(id) => <PasswordInput id={id} className="input" value={imp.password} onChange={(e) => setImp({ ...imp, password: e.target.value })} autoComplete="new-password" />}</Field>
              {impError && <p className="err" role="alert">{impError}</p>}
              {impResult && <p className="muted small" role="status">Done: {impResult.groupsCreated} groups, {impResult.studentsCreated} students, {impResult.attendanceCopied} attendance records and {impResult.submissionsCopied} submissions added.</p>}
              <div><Button type="submit" variant="primary" loading={impBusy}>Create teacher and import</Button></div>
            </form>
          </Card>
          <Card title="Change the admin password" icon="settings">
            <ol className="muted small" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
              <li>On your computer run <code>npm run admin:setup</code>.</li>
              <li>Copy <code>ADMIN_LOGIN</code> and <code>ADMIN_PASSWORD_HASH</code> into Vercel → Settings → Environment Variables. Do not replace the setup secret after passkeys are enrolled.</li>
              <li>Redeploy. All existing admin sessions end automatically; registered passkeys remain available.</li>
            </ol>
            <p className="muted small">To allow the panel only from certain networks, set <code>ADMIN_ALLOWED_IPS</code> (comma-separated IP addresses).</p>
          </Card>
          <Card title="Account" icon="user">
            <div className="col">
              <div><span className="muted small">Name</span><div><b>{user.name}</b></div></div>
              <div><span className="muted small">Username</span><div><b>{user.login}</b></div></div>
              <Segmented value={theme} onChange={(t) => { applyTheme(t); setTheme(t); }} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
              <div><Button variant="soft-danger" onClick={() => { logout(); nav('/'); }}>Log out</Button></div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
