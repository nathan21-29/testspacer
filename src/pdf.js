import { AnnotationMode, GlobalWorkerOptions, Util, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { contentBounds, findAnswerChoices, hasInlineChoices, questionStarts, quietCut, readInk, sectionHeading, textLines } from './detection';
import { findEquations } from './equations';
import { gapPositions, layoutPage } from './layout';

GlobalWorkerOptions.workerSrc = pdfWorker;

const vendor = new URL(import.meta.env.BASE_URL + 'vendor/', document.baseURI).href;
const pdfAssets = vendor + 'pdf/';

async function openPdf(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  return getDocument({
    data,
    cMapUrl: pdfAssets + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: pdfAssets + 'standard_fonts/',
    wasmUrl: pdfAssets + 'wasm/',
    iccUrl: pdfAssets + 'iccs/',
    isEvalSupported: false,
  });
}

async function renderPage(page, canvas, scale) {
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport, annotationMode: AnnotationMode.ENABLE }).promise;
  return viewport;
}

export function createScanner() {
  let worker;
  return {
    async recognize(canvas, scale) {
      worker ??= (async () => {
        const { createWorker, PSM } = await import('tesseract.js');
        const ocr = await createWorker('eng', 1, {
          workerPath: vendor + 'ocr/worker.js',
          corePath: vendor + 'ocr/core.wasm.js',
          langPath: vendor + 'ocr/',
          workerBlobURL: false,
          cacheMethod: 'none',
          errorHandler: () => {},
        });
        await ocr.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
        return ocr;
      })();

      const ocr = await worker;
      const { data } = await ocr.recognize(canvas, {}, { blocks: true });
      return (data.blocks ?? []).flatMap((block) => block.paragraphs)
        .flatMap((paragraph) => paragraph.lines)
        .map((line) => ({
          text: line.text.trim(),
          x: line.bbox.x0 / scale,
          top: line.bbox.y0 / scale,
          numberColumn: /^\d{1,3}$/.test(line.words[0]?.text) && line.words.length > 1
            && line.words[1].bbox.x0 - line.words[0].bbox.x1 > 7 * scale,
        })).sort((a, b) => a.top - b.top);
    },
    async close() {
      if (worker) await worker.then((ocr) => ocr.terminate(), () => {});
    },
  };
}

function markLine(line, ink) {
  const { top } = line;
  const target = Math.max(2, top - 4);
  const cut = quietCut(ink, target, Math.max(0, top - Math.max(24, (line.font ?? 10) * 2.7)), top);
  return { top, cut, y: cut ?? target };
}

export async function inspectPdf(file, scanner, onProgress) {
  const task = await openPdf(file);
  const canvas = document.createElement('canvas');
  try {
    const pdf = await task.promise;
    const pages = [];
    const choiceContext = {};
    const choiceQuestions = new Set();
    let scanned = 0;
    let ocrFailed = false;
    for (let index = 0; index < pdf.numPages; index += 1) {
      onProgress('Reading page ' + (index + 1) + ' of ' + pdf.numPages);
      const page = await pdf.getPage(index + 1);
      const viewport = page.getViewport({ scale: 1 });
      const { width, height } = viewport;
      const sourceLines = textLines(await page.getTextContent(), viewport, Util);
      let lines = sourceLines;
      const scale = Math.min(1.6, 1400 / Math.max(width, height));
      await renderPage(page, canvas, scale);
      const ink = readInk(canvas, height);
      if (lines.reduce((sum, line) => sum + line.text.replace(/\s/g, '').length, 0) < 30
          && ink.rows.filter((row) => row > 4).length > 16) {
        scanned += 1;
        onProgress('Scanning page ' + (index + 1) + ' of ' + pdf.numPages);
        try {
          const scanScale = Math.min(2.4, 2200 / Math.max(width, height));
          await renderPage(page, canvas, scanScale);
          const recognized = await scanner.recognize(canvas, scanScale);
          if (recognized.length > lines.length) lines = recognized;
        } catch {
          ocrFailed = true;
        }
      }

      const choices = findAnswerChoices(lines, choiceContext, choiceQuestions);
      const headings = lines.filter((line) => {
        const heading = sectionHeading(line.text);
        return heading && heading.kind !== 'title';
      })
        .map((line) => ({ kind: 'heading', ...markLine(line, ink) }));
      const equations = lines === sourceLines
        ? findEquations(lines.filter((line) => !choices.has(line) && !hasInlineChoices(line.text)
          && !sectionHeading(line.text)), canvas, width, height)
        : [];
      const markers = questionStarts(lines, width, height, choices).map(({ line, kind }, markerIndex) => ({
        id: index + ':' + markerIndex,
        kind,
        line,
        label: line.text,
        ...markLine(line, ink),
      }));
      pages.push({ width, height, ink, markers, headings, equations, ...contentBounds(lines, ink, height) });
      page.cleanup();
    }

    if (!pages.some((page) => page.markers.some((marker) => marker.kind === 'main'))) {
      const lettered = pages.flatMap((page) => page.markers).filter((marker) => marker.kind === 'sub');
      if (lettered.length > 1) lettered.forEach((marker) => { marker.kind = 'main'; });
    }
    const numbered = pages.some((page) => page.markers.some((marker) => marker.kind === 'main'));
    for (const page of pages) {
      page.markers = page.markers.filter((marker) => !numbered || marker.kind !== 'prompt')
        .map(({ line, ...marker }) => ({ ...marker, kind: marker.kind === 'prompt' ? 'main' : marker.kind,
          response: choiceQuestions.has(line) ? 'choice' : 'written' }));
    }
    return { pages, scanned, ocrFailed };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    await task.destroy();
  }
}

export async function previewPage(file, index, canvas) {
  const task = await openPdf(file);
  try {
    const page = await (await task.promise).getPage(index + 1);
    const { width, height } = page.getViewport({ scale: 1 });
    await renderPage(page, canvas, Math.min(1.6, 1550 / Math.max(width, height)));
  } finally {
    await task.destroy();
  }
}

function drawPaper(page, part, type, rgb) {
  if (type === 'blank') return;
  const width = page.getWidth();
  const margin = Math.min(42, width / 8);
  const top = page.getHeight() - part.at;
  const bottom = top - part.gap;
  const step = type === 'ruled' ? 20 : 14;
  const color = rgb(0.78, 0.8, 0.87);
  for (let y = top - step; y > bottom + 3; y -= step) {
    page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, color, thickness: 0.45 });
  }
  if (type === 'grid' && part.gap >= 2 * step + 4) {
    const lastLine = top - Math.floor((part.gap - 4) / step) * step;
    for (let x = margin; x <= width - margin; x += step) {
      page.drawLine({ start: { x, y: top - step }, end: { x, y: lastLine }, color, thickness: 0.45 });
    }
  }
}

export async function makeSpacedPdf(file, analysis, settings) {
  const positions = gapPositions(analysis, settings.subparts);
  if (!analysis.pages.some((page) => page.markers.length)) throw new Error('Mark at least one question before exporting.');

  const lib = await import('pdf-lib');
  const { PDFDocument, StandardFonts, degrees, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } = lib;
  const source = await PDFDocument.load(await file.arrayBuffer());
  const output = await PDFDocument.create();
  output.setTitle(file.name.replace(/\.pdf$/i, '') + ' (writing space)');
  output.setCreator('PenEstate');
  const tex = settings.latex && analysis.pages.some((page) => page.equations.length) ? await import('./tex') : null;
  const mathFont = tex ? await output.embedFont(StandardFonts.Helvetica) : null;
  let typeset = 0;
  const task = await openPdf(file);
  try {
    const viewer = await task.promise;
    for (const [index, info] of analysis.pages.entries()) {
      const cuts = positions[index];
      const equations = tex ? tex.fitEquations(info.equations, mathFont) : [];
      if (!cuts.size && !equations.length) {
        const [copy] = await output.copyPages(source, [index]);
        output.addPage(copy);
        continue;
      }
      const page = await viewer.getPage(index + 1);
      const viewport = page.getViewport({ scale: 1 });
      const [left, bottom, right, top] = page.view;
      const [x, y] = viewport.convertToViewportPoint(left, bottom);
      const annotations = await page.getAnnotations();
      let image;
      let embedded;
      const original = source.getPage(index);
      if (original.node.Contents() && !annotations.some((annotation) => annotation.subtype !== 'Link')) {
        embedded = await output.embedPage(original, { left, bottom, right, top });
      }
      if (!embedded) {
        const canvas = document.createElement('canvas');
        await renderPage(page, canvas, Math.min(2.5, 2500 / Math.max(info.width, info.height)));
        image = await output.embedPng(canvas.toDataURL('image/png'));
        canvas.width = 0;
        canvas.height = 0;
      }
      page.cleanup();

      const layout = cuts.size ? layoutPage(info, cuts, settings.space) : [[{ from: 0, to: info.height, at: 0 }]];
      for (const parts of layout) {
        const result = output.addPage([info.width, info.height]);
        for (const part of parts) {
          if ('gap' in part) {
            drawPaper(result, part, settings.paper, rgb);
            continue;
          }
          const topY = info.height - part.at;
          result.pushOperators(
            pushGraphicsState(),
            rectangle(0, topY - (part.to - part.from), info.width, part.to - part.from),
            clip(), endPath(),
          );
          if (embedded) {
            result.drawPage(embedded, {
              x, y: topY + part.from - y,
              width: (right - left) * page.userUnit,
              height: (top - bottom) * page.userUnit,
              rotate: degrees(-page.rotate),
            });
          } else {
            result.drawImage(image, {
              x: 0, y: topY + part.from - info.height, width: info.width, height: info.height,
            });
          }
          for (const equation of equations) {
            if (equation.inkTop < part.from || equation.inkBottom > part.to) continue;
            tex.drawEquation(result, equation, topY + part.from, mathFont);
            typeset += 1;
          }
          result.pushOperators(popGraphicsState());
        }
      }
    }
    return { output: await output.save(), typeset };
  } finally {
    await task.destroy();
  }
}
