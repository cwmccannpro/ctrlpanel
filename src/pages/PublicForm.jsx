import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { publicApi } from '../lib/businessStore.js';
import '../styles/businessPublic.css';

/** A business's lead form at /f/:slug. No sign-in; also embeddable with ?embed=1. */
export default function PublicForm() {
  const { slug } = useParams();
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle');
  const embed = new URLSearchParams(window.location.search).has('embed');

  useEffect(() => {
    publicApi.form(slug).then((f) => { setForm(f); document.title = f.business; }).catch((e) => setError(e.message));
  }, [slug]);

  async function submit(event) {
    event.preventDefault();
    setState('sending');
    setErrors({});
    try {
      const result = await publicApi.submit(slug, values);
      if (result.ok === false) { setErrors(result.errors || {}); setState('idle'); return; }
      setState('done');
    } catch (e) {
      setErrors({ contact: e.message });
      setState('idle');
    }
  }

  return (
    <main className={`pub${embed ? ' pub--embed' : ''}`}>
      <div className="pub-card">
        {error && <p className="pub-error">{error}</p>}
        {!form && !error && <p className="pub-muted">Loading…</p>}
        {form && state === 'done' && (
          <div className="pub-done"><span className="pub-check" aria-hidden="true">✓</span><h1>{form.thank_you || 'Thanks! We will be in touch shortly.'}</h1></div>
        )}
        {form && state !== 'done' && (
          <form onSubmit={submit} noValidate>
            <h1>{form.business}</h1>
            <p className="pub-muted">{form.name}</p>
            {form.fields.map((field) => (
              <label key={field.key} className="pub-field">
                <span>{field.label}{field.required ? ' *' : ''}</span>
                {field.type === 'textarea'
                  ? <textarea rows={4} value={values[field.key] || ''} onChange={(e) => setValues({ ...values, [field.key]: e.target.value })} maxLength={4000} />
                  : <input type={field.type || 'text'} value={values[field.key] || ''} onChange={(e) => setValues({ ...values, [field.key]: e.target.value })} maxLength={200}
                    autoComplete={field.key === 'name' ? 'name' : field.key === 'email' ? 'email' : field.key === 'phone' ? 'tel' : 'off'} required={field.required} />}
                {errors[field.key] && <small className="pub-error">{errors[field.key]}</small>}
              </label>
            ))}
            <input className="pub-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={values.website || ''} onChange={(e) => setValues({ ...values, website: e.target.value })} />
            {errors.contact && <p className="pub-error">{errors.contact}</p>}
            <p className="pub-fine">By sending this you agree to be contacted by {form.business} by email or text. Reply STOP to opt out of texts.</p>
            <button type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
          </form>
        )}
      </div>
    </main>
  );
}
