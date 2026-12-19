import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Field, Icon } from '../../components/ui';
import QrScanModal from './QrScanModal';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { groupLabel } from '../../lib/format';

/** O'quvchi: ism + guruh kodi bilan kiradi (ro'yxatdan o'tish shart emas). */
export default function JoinPage() {
  const [params] = useSearchParams();
  const { joinStudent } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [code, setCode] = useState((params.get('code') || '').toUpperCase());
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);

  // Kod to'liq kiritilganda guruh nomini ko'rsatamiz (o'quvchi to'g'ri guruhga kirayotganini ko'rsin).
  useEffect(() => {
    const c = code.replace(/[^A-Za-z0-9]/g, '');
    setGroup(null);
    if (c.length < 6) return undefined;
    let alive = true;
    api.get('auth', 'group-by-code', { code: c }).then((r) => alive && setGroup(r.group)).catch(() => {});
    return () => { alive = false; };
  }, [code]);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await joinStudent(name.trim(), code);
      nav('/app', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="join-page">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <Button onClick={() => nav('/')}><Icon name="arrowLeft" size={16} />Bosh sahifa</Button>
      </header>
      <div className="join-card card">
        <span className="join-ico"><Icon name="users" size={34} /></span>
        <h1>Guruhga <em>qo'shiling</em></h1>
        <p className="muted center">Ismingiz va ustoz bergan guruh kodini kiriting</p>
        <form onSubmit={submit} className="col gap-lg mt">
          <Field label="Ismingiz" icon="user">
            {(id) => <div className="input-icon"><Icon name="user" size={18} /><input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ism Familiya" autoComplete="name" maxLength={60} required minLength={2} /></div>}
          </Field>
          <Field label="Guruh kodi" icon="users" hint={group ? undefined : "Kodni ustozingizdan oling (masalan: K7M2QX)"}>
            {(id) => (
              <div className="input-icon"><Icon name="link" size={18} />
                <input id={id} className="input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7M2QX" maxLength={12} autoCapitalize="characters" required />
              </div>
            )}
          </Field>
          {group && <div className="callout row"><Icon name="check" size={18} style={{ color: 'var(--success)' }} /><span>Guruh: <b>{groupLabel(group)}</b></span></div>}
          {error && <p className="err" role="alert">{error}</p>}
          <Button type="submit" variant="primary" size="lg" block loading={busy}><Icon name="arrowRight" size={18} />Kirish</Button>
        </form>
        <div className="or"><span>yoki</span></div>
        <Button variant="outline" block onClick={() => setScan(true)}><Icon name="qr" size={18} />QR kodni skanerlash</Button>
      </div>
      {scan && <QrScanModal onClose={() => setScan(false)} onCode={(c) => { setCode(c.toUpperCase()); setScan(false); }} />}
    </div>
  );
}
