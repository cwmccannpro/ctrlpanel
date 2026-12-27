import { Link } from 'react-router-dom';

export default function AuthBrand() {
  return (
    <Link className="auth-brand" to="/" aria-label="CTRLpanel by ONYX home">
      <span><strong>CTRLpanel</strong><small>by ONYX</small></span>
    </Link>
  );
}
