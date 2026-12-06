import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import { concatTransformationMatrix, popGraphicsState, pushGraphicsState, rgb } from 'pdf-lib';

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const typesetter = mathjax.document('', {
  InputJax: new TeX({ packages: ['base', 'ams'], maxMacros: 200, maxBuffer: 1000 }),
  OutputJax: new SVG({ fontCache: 'none' }),
});
const parser = new DOMParser();
const ink = rgb(0.12, 0.11, 0.11);

function prepareFormula(tex) {
  const converted = typesetter.convert(tex, { display: false });
  const content = parser.parseFromString(adaptor.outerHTML(converted), 'text/html');
  const svg = content.querySelector('svg');
  if (!svg || svg.querySelector('[data-mml-node="merror"], text, use, foreignObject')) return null;
  const [xMin, yMin, width, height] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  if (!(width > 0 && height > 0)) return null;
  return { svg, xMin, yMin, width, height };
}

function drawShapes(page, node) {
  const matrix = node.transform?.baseVal.consolidate()?.matrix;
  if (matrix) {
    page.pushOperators(pushGraphicsState(),
      concatTransformationMatrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
  }
  if (node.localName === 'path') {
    // drawSvgPath flips its input. The outer matrix already uses SVG's vertical axis.
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, -1, 0, 0));
    page.drawSvgPath(node.getAttribute('d'), { x: 0, y: 0, color: ink });
    page.pushOperators(popGraphicsState());
  } else if (node.localName === 'rect') {
    page.drawRectangle({
      x: Number(node.getAttribute('x')), y: Number(node.getAttribute('y')),
      width: Number(node.getAttribute('width')), height: Number(node.getAttribute('height')), color: ink,
    });
  } else {
    for (const child of node.children) drawShapes(page, child);
  }
  if (matrix) page.pushOperators(popGraphicsState());
}

function fitEquation(equation, font) {
  try {
    const formula = prepareFormula(equation.tex);
    if (!formula) return null;
    const lead = font.widthOfTextAtSize(equation.prefix, equation.size);
    const tail = font.widthOfTextAtSize(equation.suffix, equation.size);
    const room = equation.right - equation.x - lead - tail - 2.1;
    const scale = Math.min(
      equation.size / 1000,
      room / formula.width,
      (equation.baseline - equation.top - 0.7) / Math.max(1, -formula.yMin),
      (equation.bottom - equation.baseline - 0.3) / Math.max(1, formula.yMin + formula.height),
    );
    if (scale < equation.size * 0.00055) return null;
    const hasProse = equation.prefix || equation.suffix;
    const inkTop = equation.baseline + Math.min(formula.yMin * scale, hasProse ? -equation.size * 0.8 : 0);
    const inkBottom = equation.baseline
      + Math.max((formula.yMin + formula.height) * scale, hasProse ? equation.size * 0.22 : 0);
    return { ...equation, formula, lead, scale, inkTop, inkBottom };
  } catch {
    return null;
  }
}

export function fitEquations(candidates, font) {
  return candidates.map((candidate) => fitEquation(candidate, font)).filter(Boolean);
}

export function drawEquation(page, equation, offset, font) {
  const { formula, scale, lead, size, prefix, suffix } = equation;
  const x = equation.x + 1.3;
  const baseline = offset - equation.baseline;
  page.drawRectangle({
    x: equation.x, y: offset - equation.bottom,
    width: equation.right - equation.x, height: equation.bottom - equation.top,
    color: rgb(...equation.background),
  });
  if (prefix) page.drawText(prefix, { x, y: baseline, font, size, color: ink });
  page.pushOperators(pushGraphicsState(),
    concatTransformationMatrix(scale, 0, 0, -scale, x + lead - formula.xMin * scale, baseline));
  drawShapes(page, formula.svg);
  page.pushOperators(popGraphicsState());
  if (suffix) page.drawText(suffix, { x: x + lead + formula.width * scale, y: baseline, font, size, color: ink });
}
