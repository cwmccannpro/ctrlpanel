import { Link } from 'react-router-dom';
import Arrow from './Arrow.jsx';

export default function GetStarted() {
  return <Link className="lp-action" to="/register">Get started <Arrow /></Link>;
}
