import { validateReadPdf } from './readLibrary.js';

export async function prepareReadCover(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 440 / image.naturalWidth, 640 / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#f5f0e7';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.87));
    if (!blob) throw new Error('Cover encoding failed.');
    return blob;
  } catch { throw new Error('This cover image could not be opened.'); }
  finally { URL.revokeObjectURL(url); }
}

export async function inspectReadPdf(file) {
  validateReadPdf(file);
  if (!(await file.slice(0, 1024).text()).includes('%PDF-')) throw new Error('This file is not a valid PDF.');
  const name = file.name.replace(/\.pdf$/i, '').trim() || 'Untitled';
  let metadata = {};
  try {
    const { pdfMetadata } = await import('./readPdfThumbnail.js');
    metadata = await pdfMetadata(file);
  } catch (error) {
    // Password prompts and rendering are handled by the browser's PDF viewer.
    if (error.name === 'InvalidPDFException') throw new Error('This PDF could not be opened.');
  }
  return {
    title: (typeof metadata.title === 'string' && metadata.title.trim() || name).slice(0, 250),
    author: (typeof metadata.author === 'string' && metadata.author.trim() || '').slice(0, 250),
    cover: metadata.cover,
  };
}
