import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { loadReadBook, openReadBook } from '../lib/readLibrary.js';
import '../styles/read.css';

const UNAVAILABLE = 'This PDF is no longer available.';

export default function OpenReadPdf() {
  const { bookId } = useParams();
  const { user } = useAuth();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    async function open() {
      if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(bookId)) throw new Error(UNAVAILABLE);
      const book = await loadReadBook(bookId, user.id);
      if (cancelled) return;
      if (!book || book.deleting) throw new Error(UNAVAILABLE);
      const url = await openReadBook(book);
      if (!cancelled) window.location.replace(url);
    }
    void open().catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [bookId, user.id, attempt]);

  return (
    <main className="read-open-pdf">
      <p role={error ? 'alert' : 'status'}>{error || 'Opening PDF…'}</p>
      {error && <div className="read-dialog-actions">
        <Link className="btn" to="/read">Back to library</Link>
        {error !== UNAVAILABLE && <button className="btn" type="button" onClick={() => setAttempt((value) => value + 1)}>Retry</button>}
      </div>}
    </main>
  );
}
