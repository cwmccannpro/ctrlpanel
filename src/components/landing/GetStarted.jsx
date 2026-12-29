import { Link } from 'react-router-dom';

export default function GetStarted({ children = 'Get started', className = '' }) {
  return <Link className={`lp-action ${className}`} to="/register">{children}</Link>;
}
