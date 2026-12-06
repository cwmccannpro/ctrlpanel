import { getSession, insert, removeStorage, signedUrl, supabase, update } from './supabase.js';

const PDF_TYPE = 'application/pdf';
const BUCKET = 'reading-library';
const CHUNK_SIZE = 6 * 1024 * 1024;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const BOOK_COLUMNS = 'id,user_id,title,author,file_name,cover,deleting,created_at';

function dataOrThrow({ data, error }) {
  if (error?.code === '42P01' || error?.code === 'PGRST205' || error?.message === 'Bucket not found') {
    throw new Error('The Read library needs its Supabase schema update.');
  }
  if (error) throw new Error(error.message);
  return data;
}

export function validateReadPdf(file) {
  if (!/\.pdf$/i.test(file.name) && file.type !== PDF_TYPE) throw new Error('Choose a PDF file.');
  if (!file.size || file.size > MAX_FILE_SIZE) throw new Error('Choose a file between 1 byte and 50 MB.');
}

const folder = (book) => `${book.user_id}/${book.id}`;
const bookPath = (book) => `${folder(book)}/book.pdf`;
const coverPath = (book) => `${folder(book)}/cover.jpg`;

export async function listReadBooks(userId) {
  const books = [];
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    const page = dataOrThrow(await supabase.from('read_books').select(BOOK_COLUMNS).eq('user_id', userId).eq('format', 'pdf')
      .order('created_at', { ascending: false }).order('id').range(start, start + pageSize - 1));
    books.push(...page);
    if (page.length < pageSize) return books;
  }
}

export async function loadReadBook(id, userId) {
  return dataOrThrow(await supabase.from('read_books').select(BOOK_COLUMNS).eq('id', id).eq('user_id', userId).eq('format', 'pdf').maybeSingle());
}

export async function loadReadCovers(books) {
  const paths = books.filter((book) => book.cover && !book.deleting).map(coverPath);
  const batches = [];
  for (let i = 0; i < paths.length; i += 100) batches.push(paths.slice(i, i + 100));
  const results = await Promise.all(batches.map((batch) => supabase.storage.from(BUCKET).createSignedUrls(batch, 3600)));
  return Object.fromEntries(results.flatMap(({ data }) => (data || [])
    .filter((item) => item.signedUrl).map((item) => [item.path.split('/')[1], item.signedUrl])));
}

export const loadReadCover = (book) => signedUrl(BUCKET, coverPath(book));
export async function openReadBook(book, download = false) {
  const url = await signedUrl(BUCKET, bookPath(book), download ? 120 : 14400, download ? { download: book.file_name } : undefined);
  if (!url) throw new Error('The PDF could not be opened.');
  return url;
}

async function uploadBookFile(book, file, onProgress) {
  const path = bookPath(book);
  const contentType = PDF_TYPE;
  if (file.size <= CHUNK_SIZE) {
    const payload = file.type === contentType ? file : file.slice(0, file.size, contentType);
    dataOrThrow(await supabase.storage.from(BUCKET).upload(path, payload, { contentType }));
    return;
  }
  const [{ Upload }, session] = await Promise.all([import('tus-js-client'), getSession()]);
  if (session?.user.id !== book.user_id) throw new Error('Sign in again to upload this book.');
  const endpoint = new URL(import.meta.env.VITE_SUPABASE_URL);
  if (endpoint.hostname.endsWith('.supabase.co')) endpoint.hostname = endpoint.hostname.replace(/\.supabase\.co$/, '.storage.supabase.co');
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/storage/v1/upload/resumable`;
  await new Promise((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: endpoint.href,
      headers: { authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      chunkSize: CHUNK_SIZE,
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      retryDelays: [0, 1000, 3000, 5000],
      metadata: { bucketName: BUCKET, objectName: path, contentType },
      onError: () => reject(new Error('The upload was interrupted. Try adding the file again.')),
      onProgress: (uploaded, total) => onProgress(uploaded / total),
      onSuccess: resolve,
    });
    upload.start();
  });
}

async function uploadCover(book, cover) {
  dataOrThrow(await supabase.storage.from(BUCKET).upload(coverPath(book), cover, {
    contentType: 'image/jpeg', cacheControl: '60', upsert: true,
  }));
}

export async function addReadBook(userId, file, metadata, onProgress) {
  validateReadPdf(file);
  const row = {
    id: crypto.randomUUID(), title: metadata.title, author: metadata.author,
    format: 'pdf', file_name: file.name.slice(0, 500), file_size: file.size, cover: Boolean(metadata.cover),
  };
  const book = { ...row, user_id: userId };
  try {
    await uploadBookFile(book, file, onProgress);
    if (metadata.cover) await uploadCover(book, metadata.cover);
    return dataOrThrow(await insert('read_books', row))[0];
  } catch (error) {
    // A lost insert response may still mean the row committed. Check before removing any files.
    try {
      const existing = await loadReadBook(book.id, userId);
      if (existing) return existing;
      await removeStorage(BUCKET, [bookPath(book), coverPath(book)]);
    } catch { /* Keep the files when the row cannot be checked. */ }
    throw error;
  }
}

async function updateReadBook(id, patch) {
  const rows = dataOrThrow(await update('read_books', id, patch));
  if (!rows?.length) throw new Error('This book is no longer available.');
  return rows[0];
}

export async function editReadBook(book, patch, cover) {
  if (cover) await uploadCover(book, cover);
  return updateReadBook(book.id, cover ? { ...patch, cover: true } : patch);
}

export async function deleteReadBook(book, onPending) {
  // Keep a recoverable row until both the file removal and the row deletion finish.
  const pending = book.deleting ? book : await updateReadBook(book.id, { deleting: true });
  onPending(pending);
  dataOrThrow(await removeStorage(BUCKET, [bookPath(book), coverPath(book)]));
  dataOrThrow(await supabase.from('read_books').delete().eq('id', book.id));
}

