import { AnnotationMode, GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

const assets = import.meta.glob([
  '/node_modules/pdfjs-dist/cmaps/*.bcmap',
  '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
  '/node_modules/pdfjs-dist/wasm/*.{wasm,js}',
], { eager: true, query: '?url', import: 'default' });
const assetDirectories = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' };

class PdfBinaryData {
  async fetch({ kind, filename }) {
    const url = assets[`/node_modules/pdfjs-dist/${assetDirectories[kind]}/${filename}`];
    if (!url) throw new Error('Missing PDF font or decoder.');
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not load PDF font or decoder.');
    return new Uint8Array(await response.arrayBuffer());
  }
}

async function firstPageCover(pdf) {
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const thumbnail = page.getViewport({ scale: Math.min(420 / viewport.width, 580 / viewport.height, 2) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(thumbnail.width));
  canvas.height = Math.max(1, Math.ceil(thumbnail.height));
  await page.render({ canvas, viewport: thumbnail, annotationMode: AnnotationMode.DISABLE }).promise;
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.87));
}

export async function pdfMetadata(file) {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), BinaryDataFactory: PdfBinaryData,
    useWorkerFetch: false, isEvalSupported: false, enableXfa: false });
  try {
    const pdf = await task.promise;
    const [metadata, cover] = await Promise.all([pdf.getMetadata().catch(() => null), firstPageCover(pdf).catch(() => null)]);
    return { title: metadata?.info.Title, author: metadata?.info.Author, cover };
  } finally { await task.destroy(); }
}
