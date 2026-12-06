import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const assets = [
  ['pdfjs-dist/cmaps', 'pdf/cmaps'],
  ['pdfjs-dist/standard_fonts', 'pdf/standard_fonts'],
  ['pdfjs-dist/wasm', 'pdf/wasm'],
  ['pdfjs-dist/iccs', 'pdf/iccs'],
  ['pdfjs-dist/LICENSE', 'pdf/LICENSE'],
  ['tesseract.js/dist/worker.min.js', 'ocr/worker.js'],
  ['tesseract.js/dist/worker.min.js.LICENSE.txt', 'ocr/worker.js.LICENSE.txt'],
  ['tesseract.js/LICENSE.md', 'ocr/LICENSE.md'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'ocr/core.wasm.js'],
  ['tesseract.js-core/LICENSE', 'ocr/core.LICENSE'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'ocr/eng.traineddata.gz'],
  ['@tesseract.js-data/eng/README.md', 'ocr/eng.README.md'],
];

await Promise.all(['pdf', 'ocr'].map((name) => mkdir(resolve('public/vendor', name), { recursive: true })));
await Promise.all(assets.map(([from, to]) => cp(
  resolve('node_modules', from), resolve('public/vendor', to), { recursive: true },
)));
