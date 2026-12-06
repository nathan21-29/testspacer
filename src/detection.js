const namedQuestion = /^(?:question|problem|exercise|q\.?)\s*#?\s*(\d{1,3})(?=$|[.\s:)\-(])/i;
const numberedQuestion = /^(?:\((\d{1,3})\)|(\d{1,3})[.)\]:](?!\d)|(\d{1,3})(?=\s*\([a-z]{1,4}\)))/;
const subquestion = /^(?:\(([a-z]|[ivx]{2,4})\)|([a-z]|[ivx]{2,4})[.)])(?=\s|[A-Z]|$)/;
const prompt = /^(?:(?:what|why|when|how|where|which|who)\b.+\?|(?:calculate|describe|determine|draw|evaluate|explain|factor|find|graph|simplify|solve|prove|show that|write)\s+\S.{6,})/i;
const choiceCue = /\b(?:multiple[- ]choice|true\s+or\s+false|(?:choose|select|pick|circle|mark|shade)\s+(?:one\b|all that apply\b|(?:the\s+)?(?:single\s+|best\s+|correct\s+)?(?:answer|option|choice|response))|(?:which|what)\b[^?.]{0,120}\b(?:following|options?|choices?)\b)/i;
const choiceHeading = /^(?:multiple[- ]choice|mcqs?|true[ /-]+(?:or[ ]+)?false)\b/i;
const writtenHeading = /^(?:short[- ]answer|(?:written|free|constructed)[- ]response|long[- ]answer|open[- ]ended)\b/i;
const sectionPrefix = /^(?:part|section)\s+[a-z0-9]+[.\s:\-\u2013\u2014]*/i;
const questionRange = /^(?:questions|problems|exercises)\s+(\d{1,3})\s*(?:[-\u2013\u2014\u2212]|to|through)\s*(\d{1,3})\b[.\s:\-\u2013\u2014]*(?:are\s+|will be\s+)?/i;
const infoHeading = /^(?:(?:general|exam|test)\s+)?(?:instructions?|information|directions|notes?)(?:\s+for\s+[^.!?]+)?\s*(?:[:.]|$)/i;
const examTitle = /^(?:[a-z]{2,8}\s*\d{2,4}[a-z]?\s*[:\-\u2013\u2014]?\s*)?(?:(?:practice|sample|mock|final)\s+)?(?:midterm(?:\s+exam(?:ination)?)?|exam(?:ination)?|test|quiz|worksheet)(?:\s+\d+)?\s*$/i;
const documentInstruction = /^(?:show (?:all |your )?(?:your )?(?:work|reasoning)(?:\s+(?:for|on)\s+(?:all|each|every)\s+(?:questions?|answers?))?[.!]?\s*$|(?:write|print|enter)\s+(?:your\s+)?(?:full\s+)?(?:name|student (?:id|number)|answers?\s+(?:on|in|clearly))\b|(?:read|follow)\s+(?:all |the )?(?:instructions|directions)\b)/i;
const optionLabel = /(?:^|\s)(?:\(([a-h1-8])\)|([a-h1-8])[.)\]:])(?=\s|$)/gi;
const workPrompt = /^(?:calculate|describe|determine|draw|evaluate|explain|factor|find|graph|simplify|solve|prove|show|sketch|state|write|give|justify|compare|identify)\b/i;

export function sectionHeading(text) {
  const section = text.match(sectionPrefix);
  const range = text.match(questionRange);
  const body = text.slice((range || section)?.[0].length ?? 0);
  const kind = choiceHeading.test(body) ? 'choice' : writtenHeading.test(body) ? 'written' : null;
  if (kind) return { kind, from: Number(range?.[1] ?? 0), to: Number(range?.[2] ?? Infinity) };
  if (section || range || infoHeading.test(body)) return { kind: 'info' };
  if (examTitle.test(body)) return { kind: 'title' };
  return null;
}

function labelFor(line) {
  const text = line.text.trim().replace(/[\u200b\u00ad]/g, '');
  const named = text.match(namedQuestion);
  if (named) return { name: named[0], number: Number(named[1]), kind: 'main' };
  const numbered = text.match(numberedQuestion);
  if (numbered) {
    return { name: numbered[0], number: Number(numbered[1] || numbered[2] || numbered[3]), kind: 'main' };
  }
  const bare = line.numberColumn && text.match(/^\d{1,3}(?=\s)/);
  if (bare) return { name: bare[0], number: Number(bare[0]), kind: 'main' };
  const sub = text.match(subquestion);
  if (sub && (sub[1] || !/^[ai]\.\s+[a-z]/.test(text))) return { name: sub[0], kind: 'sub' };
  return null;
}

function isDocumentInfo(text, label) {
  const body = label ? text.slice(label.name.length).replace(/^[\s:.-]+/, '') : text;
  const heading = sectionHeading(body);
  return heading?.kind === 'info' || heading?.kind === 'title' || documentInstruction.test(body);
}

function optionLabels(line) {
  const matches = [...line.text.matchAll(optionLabel)];
  const bareNumber = line.numberColumn && line.text.match(/^([1-8])(?=\s)/);
  if (!matches.length && bareNumber) {
    return [{ type: 'number', value: Number(bareNumber[1]), body: line.text.slice(1).trim() }];
  }
  if (matches[0]?.index !== 0) return [];
  return matches.map((match, index) => {
    const label = match[1] || match[2];
    const lower = label.toLowerCase();
    return {
      type: /\d/.test(label) ? 'number' : label === lower ? 'lower' : 'upper',
      value: /\d/.test(label) ? Number(label) : lower.charCodeAt(0) - 96,
      body: line.text.slice(match.index + match[0].length, matches[index + 1]?.index).trim(),
    };
  }).filter((label, _, labels) => label.type === labels[0].type);
}

function looksLikeChoices(run) {
  const { labels, type, cue, continued, stem, written } = run;
  const numbers = new Set(labels.map(({ value }) => value));
  const startsAtOne = numbers.has(1);
  const consecutive = [...numbers].some((value) => numbers.has(value + 1));
  if (type === 'lower' && continued && labels.every(({ body }) => workPrompt.test(body))) return false;
  if (!consecutive) return continued && !startsAtOne;
  if (type === 'number') return (startsAtOne || continued) && cue;
  if (type === 'upper') return startsAtOne || cue || continued;
  if (cue || continued) return true;
  if (labels.length === 2 && labels.every(({ body }) => /^(?:yes|no|true|false)[.!]?$/i.test(body))) return true;
  return !written && stem && numbers.has(1) && numbers.has(2) && numbers.has(3)
    && labels.every(({ body }) => body && body.length < 70 && !workPrompt.test(body) && !body.endsWith('?'));
}

export function findAnswerChoices(lines, context = {}, choiceQuestions = new Set()) {
  const choices = new Set();
  let run;

  const finish = () => {
    if (run && looksLikeChoices(run)) {
      for (const line of run.lines) choices.add(line);
      if (run.stem) choiceQuestions.add(run.stem.line);
      context.continued = true;
    }
    run = undefined;
  };

  for (const line of lines) {
    const { text, x, top } = line;
    const heading = sectionHeading(text);
    const label = labelFor(line);
    if (heading || isDocumentInfo(text, label)) {
      finish();
      if (heading?.kind === 'title') continue;
      context.stem = undefined;
      context.continued = false;
      if (heading?.kind === 'choice' || heading?.kind === 'written') context.section = heading;
      continue;
    }

    const labels = optionLabels(line);
    const first = labels[0];
    const stem = context.stem;
    const cue = context.section?.kind === 'choice' || Boolean(stem?.choice);
    const nestedNumber = first?.type === 'number' && stem && cue
      && (x > stem.x + 10 || (stem.named && x >= stem.x - 4))
      && (first.value === 1 || run?.type === 'number' || context.continued);
    if (first && (first.type !== 'number' || nestedNumber)) {
      if (run && (run.type !== first.type
          || (first.value === 1 && run.labels.some(({ value }) => value === 1)))) finish();
      run ??= { lines: [], labels: [], type: first.type, cue, continued: context.continued, stem, x, top,
        written: context.section?.kind === 'written' };
      run.lines.push(line);
      run.labels.push(...labels);
      run.x = Math.min(run.x, x);
      run.top = top;
      continue;
    }

    if (run && x > run.x + 5 && top - run.top < 23 && labelFor(line)?.kind !== 'main') {
      run.lines.push(line);
      run.top = top;
      continue;
    }

    finish();
    const named = namedQuestion.test(text);
    if (label?.kind === 'main' || prompt.test(text)) {
      const section = context.section;
      if (section && label?.number !== undefined && (label.number < section.from || label.number > section.to)) {
        context.section = undefined;
      }
      const body = label ? text.slice(label.name.length).replace(/^[\s:.-]+/, '') : text;
      const trueFalse = /^(?:true\s+or\s+false\b|(?:state|mark|indicate)\s+whether\b.*\btrue\s+or\s+false\b)/i.test(body)
        && !/\b(?:explain|justify|prove|show)\b/i.test(body);
      if (context.section?.kind === 'choice' || hasInlineChoices(text) || trueFalse) {
        choiceQuestions.add(line);
      }
      context.stem = { line, x, named, choice: choiceCue.test(text) };
      context.continued = false;
    } else if (stem && choiceCue.test(text)) {
      stem.choice = true;
    }
  }
  finish();
  return choices;
}

export function hasInlineChoices(text) {
  const [first, second, next] = [...text.matchAll(optionLabel)].filter((match) => match.index > 0);
  if (!second) return false;
  const a = (first[1] || first[2]).toLowerCase();
  const b = (second[1] || second[2]).toLowerCase();
  if (a === '1' && b === '2') return choiceCue.test(text);
  return a === 'a' && b === 'b' && (choiceCue.test(text)
    || [text.slice(first.index + first[0].length, second.index), text.slice(second.index + second[0].length, next?.index)]
      .every((body) => body.trim() && !workPrompt.test(body.trim())));
}

export function questionStarts(lines, width, height, answerChoices = new Set()) {
  const candidates = lines.flatMap((line) => {
    if (line.top > height - 18 || answerChoices.has(line) || sectionHeading(line.text)) return [];
    const label = labelFor(line);
    if (isDocumentInfo(line.text, label)) return [];
    if (label) return [{ ...label, line, ...line }];
    return line.x < width * 0.22 && prompt.test(line.text)
      ? [{ kind: 'prompt', line, ...line }] : [];
  });
  const main = candidates.filter((candidate) => candidate.kind === 'main');
  return candidates.filter((candidate) => {
    if (candidate.x < width * (candidate.kind === 'main' ? 0.28 : 0.38)) return true;
    return main.some((other) => other !== candidate
      && Math.abs(other.x - candidate.x) < 14
      && Math.abs(other.number - candidate.number) === 1
      && candidate.x < width * 0.43);
  });
}

export function activeMarkers(page, includeSubparts) {
  return page.markers.filter((marker) => marker.kind !== 'sub' || includeSubparts)
    .sort((a, b) => (a.top ?? a.y) - (b.top ?? b.y));
}

export function questionCount(analysis, includeSubparts) {
  return analysis?.pages.reduce((count, page) => count + activeMarkers(page, includeSubparts).length, 0) ?? 0;
}

export function textLines(content, viewport, util) {
  const pieces = content.items.flatMap((item) => {
    if (!item.str?.trim()) return [];
    const [a, b, , , x, base] = util.transform(viewport.transform, item.transform);
    if (Math.abs(b) > Math.abs(a) * 0.38) return [];
    const font = Math.max(4, Math.hypot(a, b));
    const ascent = content.styles[item.fontName]?.ascent;
    const top = base - font * (ascent > 0 ? Math.min(ascent, 1.2) : 0.8);
    return [{ text: item.str, x, base, top, font, right: x + item.width * viewport.scale * viewport.userUnit }];
  });
  pieces.sort((a, b) => a.base - b.base);
  const rows = [];
  for (const piece of pieces) {
    const row = rows.at(-1);
    if (row && piece.base - row[0].base < 3.2) row.push(piece);
    else rows.push([piece]);
  }

  const lines = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let group = [];
    const addLine = () => {
      if (!group.length) return;
      lines.push({
        x: group[0].x,
        right: Math.max(...group.map((part) => part.right)),
        base: group[0].base,
        font: group[0].font,
        top: Math.min(...group.map((part) => part.top)),
        text: group.map((part, index) => {
          const space = index > 0 && part.x - group[index - 1].right > 1.2 ? ' ' : '';
          return space + part.text;
        }).join('').replace(/\s+/g, ' ').trim(),
        numberColumn: group.length > 1 && /^\s*\d{1,3}\s*$/.test(group[0].text)
          && group[1].x - group[0].right > 5,
      });
      group = [];
    };
    for (const part of row) {
      if (group.length && part.x - group.at(-1).right > 54) addLine();
      group.push(part);
    }
    addLine();
  }
  return lines.sort((a, b) => a.top - b.top);
}

export function readInk(canvas, height) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const rows = new Uint16Array(canvas.height);
  for (let row = 0; row < canvas.height; row += 1) {
    const start = row * canvas.width * 4;
    for (let col = 0; col < canvas.width; col += 1) {
      const offset = start + col * 4;
      if (Math.min(data[offset], data[offset + 1], data[offset + 2]) < 230 && data[offset + 3] > 160) {
        rows[row] += 1;
      }
    }
  }
  return { rows, scale: canvas.height / height };
}

export function quietCut(ink, guess, earliest, latest) {
  const { rows, scale } = ink;
  // Leave clearance for antialiased vector strokes and marks around the text baseline.
  const clearance = Math.ceil(1.25 * scale);
  const first = Math.max(clearance, Math.ceil(earliest * scale));
  const last = Math.min(rows.length - 1 - clearance, Math.floor(latest * scale));
  let best = null;
  let distance = Infinity;
  for (let row = first, clearRows = 0, scan = first - clearance; row <= last; scan += 1) {
    clearRows = rows[scan] ? 0 : clearRows + 1;
    if (scan < row + clearance) continue;
    if (clearRows >= 2 * clearance + 1 && Math.abs(row / scale - guess) < distance) {
      best = row / scale;
      distance = Math.abs(best - guess);
    }
    row += 1;
  }
  return best;
}

export function contentBounds(lines, ink, height) {
  const { rows, scale } = ink;
  let last = rows.length - 1;
  while (last > 0 && rows[last] === 0) last -= 1;
  const bottom = last / scale;
  const footer = lines.find((line) => line.top > height * 0.84
    && /^(?:[\u2013\u2014-]\s*)?(?:page\s+)?\d{1,3}(?:\s*(?:of|\/)\s*\d{1,3})?(?:\s*[\u2013\u2014-])?$/i.test(line.text));
  if (footer && bottom - footer.top < 34) {
    let previous = Math.max(0, Math.floor((footer.top - 4) * scale));
    while (previous > 0 && rows[previous] === 0) previous -= 1;
    if (footer.top - previous / scale > 14) {
      return { tail: Math.min(previous / scale + 7, footer.top - 4), bottom, footerStart: footer.top - 4 };
    }
  }
  return { tail: Math.min(height, bottom + 8), bottom };
}
