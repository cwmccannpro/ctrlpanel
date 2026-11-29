export default function ReadCover({ book, src }) {
  return (
    <span className="read-cover">
      <span className="read-cover-fallback" aria-hidden="true">
        <span className="read-cover-format">PDF</span>
        <span className="read-cover-title">{book.title}</span>
        {book.author && <span className="read-cover-author">{book.author}</span>}
      </span>
      {src && <img key={src} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onError={(event) => { event.currentTarget.hidden = true; }} />}
    </span>
  );
}
