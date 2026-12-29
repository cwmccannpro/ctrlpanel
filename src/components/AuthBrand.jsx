import { Link } from 'react-router-dom';

export default function AuthBrand() {
  return (
    <Link className="auth-brand" to="/" aria-label="Velvet Ox home">
      <img src="/icons/velvet-ox-192.png" width="48" height="48" alt="" /><span><strong>Velvet Ox</strong></span>
    </Link>
  );
}
