import { Link } from 'react-router-dom';

export default function AuthBrand() {
  return (
    <Link className="auth-brand" to="/" aria-label="CTRLpanel by ONYX home">
      <img src="/favicon.svg" width="42" height="42" alt="" />
      <span><strong>CTRLpanel</strong><small>by ONYX</small></span>
    </Link>
  );
}
