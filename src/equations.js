const symbols = {
  '−': '-', '×': '\\times ', '÷': '\\div ', '·': '\\cdot ', '⋅': '\\cdot ',
  '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ',
  '±': '\\pm ', '∞': '\\infty ', '→': '\\to ',
  'α': '\\alpha ', 'β': '\\beta ', 'γ': '\\gamma ', 'δ': '\\delta ',
  'θ': '\\theta ', 'λ': '\\lambda ', 'μ': '\\mu ', 'π': '\\pi ',
  'ρ': '\\rho ', 'σ': '\\sigma ', 'φ': '\\phi ', 'ω': '\\omega ',
};
const superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const subscripts = '₀₁₂₃₄₅₆₇₈₉';
const functions = /\b(?:sin|cos|tan|log|ln|exp|lim|cot|sec|csc)\b/g;
const allowedCommands = new Set([
  'frac', 'dfrac', 'tfrac', 'sqrt', 'left', 'right', 'cdot', 'times', 'div', 'le', 'leq', 'ge', 'geq',
  'ne', 'neq', 'approx', 'pm', 'mp', 'infty', 'to', 'alpha', 'beta', 'gamma', 'delta', 'theta', 'lambda',
  'mu', 'pi', 'rho', 'sigma', 'phi', 'omega', 'Delta', 'Omega', 'Sigma', 'sum', 'prod', 'int', 'oint',
  'lim', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'exp', 'partial', 'in', 'notin',
  'cup', 'cap', 'mathbf', 'mathit', 'mathrm', 'mathbb', 'operatorname', 'bar', 'hat', 'vec',
  'vert', 'lvert', 'rvert', 'quad', 'qquad', 'ldots', 'cdots', 'overline', 'underline', 'text',
]);

function validTex(tex) {
  return tex.length > 0 && tex.length < 220
    && [...tex.matchAll(/\\([a-zA-Z]+)/g)].every((command) => allowedCommands.has(command[1]))
    && !/[%#]/.test(tex);
}

function plainTex(text, hasLead) {
  if (!/[=<>+*/^_−×÷·⋅≤≥≠≈±√⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉-]/u.test(text)) return '';
  if (!hasLead && /^\d+(?:[-/]\d+)+$/.test(text)) return '';
  if (/[A-Za-z]{2,}/.test(text.replace(functions, ''))) return '';
  if (!/^[0-9a-zA-Zαβγδθλμπρσφω\s.,+*/^_−×÷·⋅≤≥≠≈±√∞→=<>()|⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉-]+$/u.test(text)) return '';
  const tex = [...text].map((character) => symbols[character] ?? character).join('')
    .replace(functions, (name) => '\\' + name + ' ')
    .replace(/([_^])([+-]?\d+|[A-Za-z])/g, '$1{$2}')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => '^{' + [...run].map((character) => superscripts.indexOf(character)).join('') + '}')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (run) => '_{' + [...run].map((character) => subscripts.indexOf(character)).join('') + '}')
    .replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√(\d+(?:\.\d+)?|[A-Za-z])/g, '\\sqrt{$1}');
  return tex.includes('√') ? '' : tex;
}

export function equationIn(text) {
  const explicit = text.match(/\\\((.+?)\\\)|\\\[(.+?)\\\]|\$\$(.+?)\$\$|\$([^$]+?)\$/);
  if (explicit) {
    const tex = explicit.slice(1).find(Boolean).trim();
    const prefix = text.slice(0, explicit.index);
    const suffix = text.slice(explicit.index + explicit[0].length);
    if (validTex(tex) && (!explicit[4] || /[=+^_\\×÷∫√]/.test(tex))
        && !/\\[([]|\$/.test(prefix + suffix)) {
      return { tex, prefix, suffix };
    }
    return null;
  }

  const label = text.match(/^(?:\d{1,3}[.)]\s+|\([a-z]\)\s+)/);
  const lead = text.match(/^(?:.{0,90}?\b(?:solve|factor|simplify|evaluate|calculate|expand|differentiate|integrate|equation|expression|formula)\b.{0,34}?:\s*)/i);
  const prefix = lead?.[0] ?? label?.[0] ?? '';
  let body = text.slice(prefix.length).trim();
  const suffix = /[.?]$/.test(body) ? body.slice(-1) : '';
  if (suffix) body = body.slice(0, -1).trimEnd();
  const tex = body.startsWith('\\') ? body : plainTex(body, Boolean(lead));
  return validTex(tex) ? { tex, prefix, suffix } : null;
}

function paperColor(canvas, pageHeight, bounds) {
  const scale = canvas.height / pageHeight;
  const left = Math.max(0, Math.floor(bounds.x * scale));
  const right = Math.min(canvas.width, Math.ceil(bounds.right * scale));
  const top = Math.max(0, Math.floor(bounds.top * scale));
  const bottom = Math.min(canvas.height, Math.ceil(bounds.bottom * scale));
  if (right - left < 4 || bottom - top < 3) return null;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const width = right - left;
  const region = context.getImageData(left, top, width, bottom - top);
  const data = region.data;
  const color = [...data.slice(0, 3)];
  if (Math.min(...color) < 225) return null;
  let outside = 0;
  for (const row of [0, region.height - 1]) {
    for (let index = row * width * 4; index < (row + 1) * width * 4; index += 4) {
      if (color.some((channel, offset) => Math.abs(channel - data[index + offset]) > 20)) outside += 1;
    }
  }
  return outside > width * 0.1 ? null : color.map((channel) => channel / 255);
}

export function findEquations(lines, canvas, width, height) {
  const equations = [];
  for (const line of lines) {
    const expression = equationIn(line.text);
    if (!expression || line.font > 40 || line.right >= width - 2) continue;
    const bounds = {
      x: Math.max(0, line.x - 1.3),
      right: Math.min(width, line.right + 1.5),
      top: line.base - line.font * 1.05,
      bottom: line.base + line.font * 0.3,
    };
    const overlaps = lines.some((other) => other !== line && other.x < bounds.right && other.right > bounds.x
      && other.top < bounds.bottom && other.base + other.font * 0.2 > bounds.top);
    if (overlaps) continue;
    const background = paperColor(canvas, height, bounds);
    if (background) equations.push({ ...expression, ...bounds, baseline: line.base, size: line.font, background });
  }
  return equations;
}
