import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button, Icon } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { homeFor } from '../../components/layout/Guards';
import { getTheme, toggleTheme } from '../../lib/theme';
import { useState } from 'react';

const FEATURES = [
  { icon: 'clipboard', title: 'Track your homework', text: 'Get assignments, submit your answers and see your results.' },
  { icon: 'video', title: 'Join live lessons', text: 'Interactive online lessons just for your own group.' },
  { icon: 'chart', title: 'See your results', text: 'Your band score, points and ranking, always in view.' },
  { icon: 'users', title: 'Learn together', text: 'Be part of the IELTS community.' },
];

export default function Landing() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [theme, setTheme] = useState(getTheme());

  // Kirgan foydalanuvchi (Log out qilmagan) to'g'ridan-to'g'ri o'z kabinetiga o'tadi.
  if (user) return <Navigate to={homeFor(user)} replace />;

  return (
    <div className="landing">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <nav className="land-links" aria-label="Main">
          <a href="#top" className="active">Home</a>
        </nav>
        <div className="row">
          <Button variant="outline" onClick={() => nav('/features')}>Features</Button>
          <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => setTheme(toggleTheme())} aria-label="Theme" />
          {user && <Button variant="primary" onClick={() => nav(homeFor(user))}>Go to dashboard</Button>}
        </div>
      </header>

      <main id="top" className="hero">
        <div className="hero-copy">
          <h1 className="hero-title">Track your homework.<br /><em>Join live lessons.</em><br />See your results.</h1>
          <p className="lead">Statista is an all-in-one IELTS platform for students and teachers. Study smarter, score higher!</p>
          <div className="row wrap">
            <Button variant="primary" size="lg" onClick={() => nav('/login')}><Icon name="grad" size={20} />I'm a student <Icon name="arrowRight" size={18} /></Button>
            <Button variant="outline" size="lg" onClick={() => nav('/teacher/login')}><Icon name="user" size={20} />I'm a teacher <Icon name="arrowRight" size={18} /></Button>
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-screen">
            <div className="art-teacher"><Icon name="user" size={64} strokeWidth={1.2} /><span className="ielts">IELTS</span></div>
            <div className="art-ctrls"><i><Icon name="mic" size={14} /></i><i><Icon name="video" size={14} /></i><i className="red"><Icon name="x" size={14} /></i><i><Icon name="users" size={14} /></i></div>
          </div>
          <div className="art-bubble">Keep going! 🎯</div>
        </div>
      </main>

    </div>
  );
}

export function Features() {
  return (
    <div className="landing">
      <header className="land-nav">
        <Link to="/" className="brand" style={{ margin: 0 }}><Icon name="grad" size={38} /><span>Statista</span></Link>
        <Link to="/">← Home</Link>
      </header>
      <section id="features" className="features-section">
        <h2>Features</h2>
        <p className="muted">Everything you need to prepare for IELTS, in one place.</p>
        <div className="features">
          {FEATURES.map((f) => (
            <div key={f.title} className="card feature">
              <span className="ico blue"><Icon name={f.icon} size={26} /></span>
              <div><b>{f.title}</b><p className="muted small">{f.text}</p></div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
