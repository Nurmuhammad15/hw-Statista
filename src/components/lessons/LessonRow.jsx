import { useNavigate } from 'react-router-dom';
import { Badge, Button, Icon } from '../ui';
import { fmtWhen } from '../../lib/format';

/**
 * Bitta dars qatori. Rol bo'yicha tugmalar:
 *  - o'quvchi: dars live bo'lsa "Qo'shilish", aks holda "Ustoz boshlaganda"
 *  - ustoz: "Boshlash" / "Kirish", rejalashtirilgan bo'lsa "Bekor qilish"
 */
export default function LessonRow({ lesson, role, onCancel, onEnd }) {
  const nav = useNavigate();
  const live = lesson.status === 'live';
  const ended = lesson.status === 'ended';
  const go = () => nav(`/room/${lesson.id}`);

  return (
    <div className={`list-item lesson-row ${lesson.status}`}>
      <span className={`thumb ${live ? 'ico red' : 'ico blue'}`}><Icon name={live ? 'video' : 'calendar'} size={20} /></span>
      <div className="grow">
        <div className="row gap-sm wrap">
          <b className="truncate">{lesson.title}</b>
          {live ? <Badge color="live">Live</Badge>
            : ended ? <Badge color="gray"><Icon name="check" size={13} />Ended</Badge>
              : <Badge color="upcoming"><Icon name="clock" size={13} />Upcoming</Badge>}
          {lesson.hasPassword && <Icon name="lock" size={14} className="muted" />}
        </div>
        <div className="muted small row gap-sm wrap">
          <span>{lesson.groupLabel}</span><span>•</span><span>{fmtWhen(lesson.scheduledAt)}</span><span>•</span><span>{lesson.durationMin} min</span>
          {live && lesson.participants > 0 && <><span>•</span><span><Icon name="users" size={13} /> {lesson.participants}</span></>}
        </div>
      </div>
      {!ended && role === 'student' && (
        live ? <Button variant="primary" size="sm" onClick={go}>Join <Icon name="arrowRight" size={15} /></Button>
          : <span className="muted small">Opens when your teacher starts</span>
      )}
      {!ended && role === 'teacher' && (
        <div className="row gap-sm">
          <Button variant="primary" size="sm" onClick={go}>{live ? 'Enter' : 'Start'}</Button>
          {live && onEnd && <Button size="sm" variant="soft-danger" onClick={() => onEnd(lesson)}>End</Button>}
          {!live && onCancel && <Button size="sm" variant="ghost" icon="trash" onClick={() => onCancel(lesson)} aria-label="Cancel" />}
        </div>
      )}
    </div>
  );
}
