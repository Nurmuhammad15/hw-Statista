import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Segmented } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { applyTheme, getTheme } from '../../lib/theme';

export default function AdminSettings() {
  const { user, logout, addAdminPasskey } = useAuth();
  const nav = useNavigate();
  const [theme, setTheme] = useState(getTheme());
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState('');
  const [passkeySuccess, setPasskeySuccess] = useState(false);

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
