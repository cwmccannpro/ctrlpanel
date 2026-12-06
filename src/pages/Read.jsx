import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import ReadCover from '../components/ReadCover.jsx';
import ReadBookDetails from '../components/ReadBookDetails.jsx';
import { addReadBook, listReadBooks, loadReadCover, loadReadCovers } from '../lib/readLibrary.js';
import { inspectReadPdf } from '../lib/readFiles.js';
import '../styles/read.css';

const bookLink = ({ id }) => `/read/${id}`;

export default function Read() {
  const { user } = useAuth();
  const toast = useToast();
  const fileInput = useRef(null);
  const [books, setBooks] = useState(null);
  const [covers, setCovers] = useState({});
  const [loadError, setLoadError] = useState('');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [upload, setUpload] = useState(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('added');
  const [details, setDetails] = useState(null);

  const load = useCallback(async (signal) => {
    setLoadError('');
    try {
      const rows = await listReadBooks(user.id);
      if (signal?.aborted) return;
      setBooks(rows);
      const urls = await loadReadCovers(rows);
      if (!signal?.aborted) setCovers((existing) => ({ ...urls, ...existing }));
    } catch (err) { if (!signal?.aborted) setLoadError(err.message); }
  }, [user.id]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function changeBook(book, newCover) {
    setBooks((rows) => rows?.map((entry) => entry.id === book.id ? book : entry));
    if (newCover) {
      const url = await loadReadCover(book);
      setCovers((urls) => ({ ...urls, [book.id]: url ? `${url}&v=${Date.now()}` : null }));
    }
  }

  async function addFiles(event) {
    const files = [...event.target.files];
    event.target.value = '';
    if (!files.length || upload) return;
    setUploadErrors([]);
    let imported = 0;
    for (const [index, file] of files.entries()) {
      const next = { name: file.name, index: index + 1, total: files.length, progress: null };
      setUpload(next);
      try {
        const metadata = await inspectReadPdf(file);
        setUpload({ ...next, uploading: true });
        const book = await addReadBook(user.id, file, metadata, (progress) => setUpload({ ...next, uploading: true, progress }));
        imported++;
        setBooks((rows) => [book, ...(rows || [])]);
        if (book.cover) {
          const url = await loadReadCover(book);
          setCovers((urls) => ({ ...urls, [book.id]: url }));
        }
      } catch (err) { setUploadErrors((errors) => [...errors, `${file.name} — ${err.message}`]); }
    }
    setUpload(null);
    if (imported) {
      setSearch('');
      toast(imported === 1 ? 'PDF added to your library.' : `${imported} PDFs added to your library.`);
    }
  }

  const query = search.trim().toLowerCase();
  const visible = useMemo(() => (books || []).filter((book) =>
    !query || `${book.title} ${book.author} ${book.file_name}`.toLowerCase().includes(query)
  ).sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title);
    if (sort === 'author') return (a.author || '\uffff').localeCompare(b.author || '\uffff') || a.title.localeCompare(b.title);
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  }), [books, query, sort]);
  const selected = books?.find((book) => book.id === details);

  return (
    <section className="read-library" aria-labelledby="read-library-title">
      <header className="read-library-header">
        <div><h1 id="read-library-title" className="page-title">Read</h1>{books && <p>{books.length} {books.length === 1 ? 'PDF' : 'PDFs'}</p>}</div>
        <input ref={fileInput} type="file" hidden multiple accept=".pdf,application/pdf" onChange={addFiles} />
        <button type="button" className="btn btn--accent" disabled={Boolean(upload) || !books} onClick={() => fileInput.current.click()}>
          <i className="ti ti-plus" aria-hidden="true" /> Add PDFs
        </button>
      </header>

      {loadError && <div className="read-library-status" role="alert"><p>{loadError}</p><button className="btn" onClick={() => void load()}>Retry</button></div>}
      {upload && <div className="read-library-status" role="status"><span>{upload.uploading ? 'Uploading' : 'Preparing'} {upload.name} {upload.total > 1 ? `(${upload.index}/${upload.total})` : ''}</span>
        <progress aria-label="Upload progress" max="1" value={upload.progress ?? undefined} /></div>}
      {!!uploadErrors.length && <div className="read-library-status read-upload-errors" role="alert"><div>{uploadErrors.map((error, index) => <p key={`${index}-${error}`}>{error}</p>)}</div><button className="btn btn--ghost" onClick={() => setUploadErrors([])}>Dismiss</button></div>}

      {!books && !loadError && <div className="read-library-status" role="status">Loading your library…</div>}
      {books?.length === 0 && !upload && <div className="read-library-empty">
        <i className="ti ti-books" aria-hidden="true" />
        <h2>Your bookshelf is empty</h2>
        <p>Add PDFs up to 50 MB each. Click a cover to open the PDF in a new tab.</p>
      </div>}

      {!!books?.length && <>
        <div className="read-library-tools">
          <label className="read-library-search"><i className="ti ti-search" aria-hidden="true" /><input className="input" type="search" aria-label="Search PDFs" placeholder="Search PDFs…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <select className="input read-library-sort" aria-label="Sort PDFs" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="added">Date added</option><option value="title">Title A–Z</option><option value="author">Author A–Z</option>
          </select>
        </div>
        {visible.length === 0 ? <p className="read-no-books">No PDFs match your search.</p> : (
          <ul className="read-shelf">
            {visible.map((book) => (
              <li className="read-shelf-item" key={book.id}>
                {book.deleting ? <button className="read-shelf-open" onClick={() => setDetails(book.id)}><ReadCover book={book} /><span className="read-book-title">{book.title}</span><span className="read-book-meta">Finish removing</span></button> : (
                  <Link className="read-shelf-open" to={bookLink(book)} target="_blank" rel="noopener noreferrer" aria-label={`${book.title} (opens in a new tab)`}>
                    <ReadCover book={book} src={covers[book.id]} />
                    <span className="read-book-title">{book.title}</span>
                    <span className="read-book-meta">{book.author || 'PDF'}</span>
                  </Link>
                )}
                {!book.deleting && <button className="btn btn--ghost btn--icon read-book-details" aria-label={`Details for ${book.title}`} title="Book details" onClick={() => setDetails(book.id)}><i className="ti ti-dots" aria-hidden="true" /></button>}
              </li>
            ))}
          </ul>
        )}
      </>}

      {selected && <ReadBookDetails key={selected.id} book={selected} cover={covers[selected.id]} onClose={() => setDetails(null)} onChange={changeBook}
        onRemove={(id) => { setBooks((rows) => rows.filter((book) => book.id !== id)); setDetails(null); toast('PDF removed.'); }} />}
    </section>
  );
}
