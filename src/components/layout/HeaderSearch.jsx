import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../ui';
import { api } from '../../lib/api';

async function loadItems(teacher) {
  if (teacher) {
    const { groups } = await api.get('groups', 'list');
    const lists = await Promise.all(groups.map((g) => api.get('groups', 'students', { group_id: g.id })
      .then((r) => r.students.map((s) => ({ key: `s${s.id}`, title: s.name, sub: `Student · ${g.label}`, to: `/teacher/groups/${g.id}` })))));
    return [...groups.map((g) => ({ key: `g${g.id}`, title: g.label, sub: 'Group', to: `/teacher/groups/${g.id}` })), ...lists.flat()];
  }
  const [hw, lessons] = await Promise.all([api.get('homework', 'list'), api.get('lessons', 'mine')]);
  return [...hw.homework.map((h) => ({ key: `h${h.id}`, title: h.title, sub: 'Homework', to: `/app/homework/${h.id}` })),
    ...lessons.lessons.map((l) => ({ key: `l${l.id}`, title: l.title, sub: 'Lesson', to: '/app/lessons' }))];
}

export default function HeaderSearch({ teacher }) {
  const nav = useNavigate();
  const [text, setText] = useState('');
  const [found, setFound] = useState(null); // null — hali qidirilmadi
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const cache = useRef(null);

  useEffect(() => {
    const q = text.trim().toLowerCase();
    setFound(null); setActive(0);
    if (!q) return undefined;
    let dead = false;
    const t = setTimeout(async () => {
      try {
        cache.current ||= loadItems(teacher);
        const items = await cache.current;
        if (!dead) setFound(items.filter((i) => i.title.toLowerCase().includes(q)).slice(0, 8));
      } catch { cache.current = null; if (!dead) setFound([]); }
    }, 250);
    return () => { dead = true; clearTimeout(t); };
  }, [text, teacher]);

  const go = (item) => { setText(''); setOpen(false); nav(item.to); };
  const onKey = (e) => {
    if (e.key === 'Escape') setOpen(false);
    if (!found?.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length); }
    if (e.key === 'Enter') go(found[active]);
  };

  return (
    <div className="search input-icon">
      <Icon name="search" size={18} />
      <input className="input" value={text} placeholder={teacher ? 'Search groups, students...' : 'Search lessons, homework...'} aria-label="Search"
        onChange={(e) => { setText(e.target.value); setOpen(true); }} onKeyDown={onKey}
        onFocus={() => { cache.current = null; setOpen(true); }} onBlur={() => setOpen(false)} />
      {open && text.trim() && (
        <div className="search-list" role="listbox">
          {!found ? <p className="muted small">Searching…</p> : !found.length ? <p className="muted small">Nothing found</p> : found.map((i, n) => (
            <button type="button" role="option" aria-selected={n === active} key={i.key} onMouseDown={(e) => e.preventDefault()} onClick={() => go(i)}>
              <b>{i.title}</b><span className="muted xs">{i.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
