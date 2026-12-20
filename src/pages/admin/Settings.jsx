import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Segmented } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { applyTheme, getTheme } from '../../lib/theme';

export default function AdminSettings() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [theme, setTheme] = useState(getTheme());

  return (
    <div className="page">
      <div className="page-head"><div><h1>Security</h1><p>How the administrator account is protected</p></div></div>
      <div className="grid two">
        <Card title="Protection" icon="lock">
          <div className="col gap-lg">
            <div className="row between"><span>Password</span><Badge color="green">Stored on the server only</Badge></div>
            <div className="row between"><span>Two-step verification</span><Badge color="green">Always required</Badge></div>
            <div className="row between"><span>Failed sign-ins</span><Badge color="green">Locked after 5 attempts</Badge></div>
            <div className="row between"><span>Session length</span><Badge color="blue">4 hours</Badge></div>
            <p className="muted small">The administrator&apos;s username, password (as a hash) and two-step key exist only in the server&apos;s environment variables. They are not in the database, the code or this website.</p>
          </div>
        </Card>
        <div className="col gap-lg">
          <Card title="Change the password or the 2-step key" icon="settings">
            <ol className="muted small" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
              <li>On your computer run <code>npm run admin:setup</code>.</li>
              <li>Copy the new <code>ADMIN_PASSWORD_HASH</code> and <code>ADMIN_TOTP_SECRET</code> into Vercel → Settings → Environment Variables.</li>
              <li>Redeploy. All admin sessions end automatically.</li>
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
