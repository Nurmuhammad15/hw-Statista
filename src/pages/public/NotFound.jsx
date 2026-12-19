import { Link } from 'react-router-dom';
import { Button } from '../../components/ui';

export default function NotFound() {
  return (
    <div className="center-box" style={{ minHeight: '100dvh' }}>
      <h1>404</h1>
      <p>Sahifa topilmadi</p>
      <Link to="/"><Button variant="primary">Bosh sahifaga</Button></Link>
    </div>
  );
}
