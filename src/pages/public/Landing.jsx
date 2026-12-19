import { Link, useNavigate } from 'react-router-dom';
import { Button, Icon } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { homeFor } from '../../components/layout/Guards';
import { getTheme, toggleTheme } from '../../lib/theme';
import { useState } from 'react';

const FEATURES = [
  { icon: 'clipboard', title: 'Uy vazifasini kuzat', text: 'Topshiriqlarni oling, javob yuboring va natijani ko\'ring.' },
  { icon: 'video', title: 'Jonli darslarga qo\'shil', text: 'Faqat o\'z guruhingiz uchun interaktiv online darslar.' },
  { icon: 'chart', title: 'Natijangni ko\'r', text: 'Band, ball va reytingingiz doim ko\'z oldingizda.' },
  { icon: 'users', title: 'Birga o\'rgan', text: 'IELTS jamoasining bir qismi bo\'ling.' },
];

export default function Landing() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [theme, setTheme] = useState(getTheme());

  return (
    <div className="landing">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <nav className="land-links" aria-label="Asosiy">
          <a href="#top" className="active">Bosh sahifa</a>
          <a href="#features">Imkoniyatlar</a>
        </nav>
        <div className="row">
          <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => setTheme(toggleTheme())} aria-label="Mavzu" />
          {user
            ? <Button variant="primary" onClick={() => nav(homeFor(user))}>Kabinetga o'tish</Button>
            : <><Button className="hide-sm" onClick={() => nav('/teacher/login')}>Ustoz kirishi</Button><Button variant="primary" onClick={() => nav('/join')}>Boshlash</Button></>}
        </div>
      </header>

      <main id="top" className="hero">
        <div className="hero-copy">
          <span className="pill"><Icon name="trophy" size={18} />IELTS muvaffaqiyat hamrohingiz</span>
          <h1 className="hero-title">Uy vazifasini kuzat.<br /><em>Jonli darslarga qo'shil.</em><br />Natijangni ko'r.</h1>
          <p className="lead">Statista — o'quvchi va ustozlar uchun hammasi bir joyda bo'lgan IELTS platformasi. Aqlliroq o'rgan, yuqoriroq natija ol!</p>
          <div className="row wrap">
            <Button variant="primary" size="lg" onClick={() => nav('/join')}><Icon name="grad" size={20} />Men o'quvchiman <Icon name="arrowRight" size={18} /></Button>
            <Button variant="outline" size="lg" onClick={() => nav('/teacher/login')}><Icon name="user" size={20} />Men ustozman <Icon name="arrowRight" size={18} /></Button>
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-card progress"><span className="muted xs">Sizning progressingiz</span><b>78%</b><div className="pbar"><i style={{ width: '78%' }} /></div></div>
          <div className="art-screen">
            <div className="art-teacher"><Icon name="user" size={64} strokeWidth={1.2} /><span className="ielts">IELTS</span></div>
            <div className="art-ctrls"><i><Icon name="mic" size={14} /></i><i><Icon name="video" size={14} /></i><i className="red"><Icon name="x" size={14} /></i><i><Icon name="users" size={14} /></i></div>
          </div>
          <div className="art-card next"><Icon name="calendar" size={22} /><div><span className="muted xs">Keyingi dars</span><b>Bugun, 19:00</b></div></div>
          <div className="art-bubble">Davom eting! 🎯</div>
        </div>
      </main>

      <section id="features" className="features">
        {FEATURES.map((f) => (
          <div key={f.title} className="card feature">
            <span className="ico blue"><Icon name={f.icon} size={26} /></span>
            <div><b>{f.title}</b><p className="muted small">{f.text}</p></div>
          </div>
        ))}
      </section>
    </div>
  );
}
