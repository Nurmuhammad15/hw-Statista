import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Field, Segmented } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { getTheme, applyTheme } from '../../lib/theme';
import { groupLabel } from '../../lib/format';

const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

export default function StudentSettings() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [band, setBand] = useState(user.targetBand ?? 7);
  const [theme, setTheme] = useState(getTheme());

  const save = async () => {
    try { await api.post('progress', 'settings', { target_band: band }); toast.success('Saved'); } catch (e) { toast.error(e.message); }
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Settings</h1></div></div>
      <div className="grid two">
        <Card title="Profile" icon="user">
          <div className="col">
            <div><span className="muted small">Name</span><div><b>{user.name}</b></div></div>
            <div><span className="muted small">Group</span><div><b>{groupLabel({ name: user.groupName, section: user.groupSection })}</b></div></div>
            <Field label="Target band"><select className="select" value={band} onChange={(e) => setBand(Number(e.target.value))}>{BANDS.map((b) => <option key={b} value={b}>{b.toFixed(1)}</option>)}</select></Field>
            <div><Button variant="primary" onClick={save}>Save</Button></div>
          </div>
        </Card>
        <Card title="Appearance and sign out" icon="settings">
          <div className="col">
            <Segmented value={theme} onChange={(t) => { applyTheme(t); setTheme(t); }} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
            <p className="hint">On this device, your name is protected by a device key. To sign in from another device, ask your teacher to reset your access.</p>
            <div><Button variant="soft-danger" onClick={() => { logout(); nav('/'); }}>Log out</Button></div>
          </div>
        </Card>
      </div>
    </div>
  );
}
