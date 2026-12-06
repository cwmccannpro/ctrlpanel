import { useState } from 'react';
import Modal from './shared/Modal.jsx';
import ReadCover from './ReadCover.jsx';
import { deleteReadBook, editReadBook, openReadBook } from '../lib/readLibrary.js';
import { prepareReadCover } from '../lib/readFiles.js';

export default function ReadBookDetails({ book, cover, onClose, onChange, onRemove }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [replacement, setReplacement] = useState(null);
  const [confirming, setConfirming] = useState(book.deleting);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action) {
    setBusy(true);
    setError('');
    try { await action(); } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function save(event) {
    event.preventDefault();
    if (!title.trim()) return;
    void run(async () => {
      const image = replacement && await prepareReadCover(replacement);
      await onChange(await editReadBook(book, { title: title.trim(), author: author.trim() }, image), Boolean(image));
      onClose();
    });
  }

  function remove() {
    void run(async () => {
      await deleteReadBook(book, onChange);
      onRemove(book.id);
    });
  }

  return (
    <Modal title={confirming ? 'Remove PDF' : 'PDF details'} onClose={busy ? undefined : onClose}>
      {confirming ? (
        <div className="read-details-confirm">
          <p>{book.deleting ? `Finish removing “${book.title}” from your library.` : `Remove “${book.title}” from your library?`}</p>
          {error && <p className="read-error" role="alert">{error}</p>}
          <div className="read-dialog-actions">
            {!book.deleting && <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>}
            <button type="button" className="btn btn--danger" disabled={busy} onClick={remove}>{busy ? 'Removing…' : 'Remove PDF'}</button>
          </div>
        </div>
      ) : (
        <form className="read-details" onSubmit={save}>
          <div className="read-details-info"><ReadCover book={book} src={cover} /><div><strong>PDF</strong><span>{book.file_name}</span></div></div>
          <label>Title<input className="input" required maxLength={250} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label>Author<input className="input" maxLength={250} value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
          <label>Cover image<input className="input read-file-field" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => {
            const file = event.target.files[0];
            setError(file?.size > 12 * 1024 * 1024 ? 'Choose a cover under 12 MB.' : '');
            setReplacement(file?.size <= 12 * 1024 * 1024 ? file : null);
            if (file?.size > 12 * 1024 * 1024) event.target.value = '';
          }} /></label>
          {error && <p className="read-error" role="alert">{error}</p>}
          <div className="read-details-tools">
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void run(async () => {
              const url = await openReadBook(book, true);
              const link = document.createElement('a');
              link.href = url;
              link.referrerPolicy = 'no-referrer';
              link.click();
            })}><i className="ti ti-download" aria-hidden="true" /> Download</button>
          </div>
          <div className="read-dialog-actions">
            <button type="button" className="btn btn--ghost read-remove" disabled={busy} onClick={() => { setConfirming(true); setError(''); }}>Remove PDF</button>
            <button type="submit" className="btn btn--accent" disabled={busy || !title.trim()}>{busy ? 'Working…' : 'Save changes'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
