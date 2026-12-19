import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Segmented } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { applyTheme, getTheme } from '../../lib/theme';

export default function TeacherSettings() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [theme, setTheme] = useState(getTheme());
  return (
    <div className="page">
      <div className="page-head"><div><h1>Settings</h1></div></div>
      <div className="grid two">
        <Card title="Profile" icon="user"><div className="col"><div><span className="muted small">Name</span><div><b>{user.name}</b></div></div><div><span className="muted small">Username</span><div><b>{user.login}</b></div></div>
          <p className="hint">New teacher account: <code>npm run teacher:add -- username password "Name"</code></p></div></Card>
        <Card title="Appearance" icon="settings"><div className="col"><Segmented value={theme} onChange={(t) => { applyTheme(t); setTheme(t); }} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <div><Button variant="soft-danger" onClick={() => { logout(); nav('/'); }}>Log out</Button></div></div></Card>
      </div>
    </div>
  );
}
