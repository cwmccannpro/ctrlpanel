import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import GoogleAccountButton from '../components/GoogleAccountButton.jsx';
import AuthBrand from '../components/AuthBrand.jsx';
import Spinner from '../components/shared/Spinner.jsx';

export default function Login({ afterSignIn = '/' }) {
  const { signIn, configured } = useAuth();
  const navigate = useNavigate();
  const destination = useLocation().state?.returnTo;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await signIn({ email, password });
    setLoading(false);
    if (error) setError(error.message);
    else navigate(typeof destination === 'string' && /^\/(?![\/\\])/.test(destination) ? destination : afterSignIn, { replace: true });
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card fade-in" onSubmit={submit}>
        <AuthBrand />

        <h1 className="auth-title">Welcome back</h1>
        <p className="auth-sub">Sign in to Velvet Ox.</p>

        {!configured && (
          <div className="auth-notice">
            Account sign-in is temporarily unavailable.
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="email">Email</label>
          <input className="input" id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password">Password</label>
          <input className="input" id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>

        {error && <div className="auth-error">{error}</div>}

        <button className="btn btn--accent" style={{ width: '100%', justifyContent: 'center' }} disabled={loading || !configured}>
          {loading ? <Spinner /> : 'Sign In'}
        </button>

        <GoogleAccountButton destination={destination || afterSignIn} />
        <p className="auth-foot">
          No account? <Link to="/register">Create one</Link>
        </p>
      </form>
    </div>
  );
}
