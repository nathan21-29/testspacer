import { activeMarkers, quietCut } from './detection.js';

function hasInk({ rows, scale }, from, to) {
  return rows.subarray(Math.floor(from * scale), Math.ceil(to * scale)).some((row) => row > 0);
}

export function gapPositions(analysis, includeSubparts) {
  const { pages } = analysis;
  const gaps = pages.map(() => new Map());
  let written = false;
  let pending = 0;
  let lastWrittenPage = -1;

  function addGap(index, y) {
    gaps[index].set(y, (gaps[index].get(y) ?? 0) + pending);
    pending = 0;
  }

  pages.forEach((page, index) => {
    const boundaries = [...activeMarkers(page, includeSubparts), ...(page.headings ?? [])]
      .sort((a, b) => (a.top ?? a.y) - (b.top ?? b.y));
    let previousTop = -1;

    for (const boundary of boundaries) {
      const top = boundary.top ?? boundary.y;
      const cut = boundary.cut === undefined ? boundary.y : boundary.cut;
      if (written) pending += 1;
      if (pending && cut !== null && cut > previousTop) {
        if (index > 0 && previousTop < 0 && top < page.height * 0.17 && !hasInk(page.ink, 0, cut)) {
          addGap(index - 1, pages[index - 1].tail);
        } else {
          addGap(index, cut);
        }
      }
      written = boundary.kind !== 'heading' && boundary.response !== 'choice';
      if (written) lastWrittenPage = index;
      previousTop = top;
    }
  });

  if (written) pending += 1;
  if (pending) {
    // Pages with no new prompt may still contain the end of a written question.
    const continuation = pages.findLastIndex((page, index) => index >= lastWrittenPage && page.bottom > 35);
    const index = Math.max(lastWrittenPage, continuation);
    addGap(index, pages[index].tail);
  }
  return gaps;
}

export function layoutPage(info, cuts, gapHeight) {
  const margin = Math.min(30, info.height / 12);
  const lastCut = Math.max(...cuts.keys());
  const hasFooter = info.footerStart !== undefined && lastCut < info.footerStart;
  const footerHeight = hasFooter ? Math.min(info.height, info.bottom + 2) - info.footerStart : 0;
  const end = Math.max(info.tail, lastCut, hasFooter ? 0 : Math.min(info.height, info.bottom + 2));
  const stops = [...new Set([...cuts.keys(), end])].sort((a, b) => a - b);
  const pages = [[]];
  const limit = info.height - Math.max(margin, footerHeight + 8);
  let cursor = 0;
  let start = 0;

  const current = () => pages.at(-1);
  const nextPage = () => {
    pages.push([]);
    cursor = margin;
  };

  for (const stop of stops) {
    // Keep each question or section together when it fits on a fresh page.
    if (stop - start <= limit - margin && cursor + stop - start > limit && current().length) nextPage();
    while (stop - start > 0.5) {
      const available = start + limit - cursor;
      let cut = stop <= available ? stop : quietCut(info.ink, available, start + 1, available);
      if (cut !== null && cut < stop && !hasInk(info.ink, start, cut)) {
        start = cut;
        continue;
      }
      if (cut === null) {
        if (current().length) {
          nextPage();
          continue;
        }
        // A tall scan or diagram can fill a page without a clear break. Use
        // the full page height to preserve it at its original size.
        cut = quietCut(info.ink, available, Math.max(start + 1, available), stop) ?? stop;
        cursor = Math.min(cursor, info.height - (cut - start));
      }
      current().push({ from: start, to: cut, at: cursor });
      cursor += cut - start;
      start = cut;
      if (stop - start > 0.5) nextPage();
    }

    let remaining = (cuts.get(stop) ?? 0) * gapHeight;
    while (remaining > 0.5) {
      if (limit - cursor < 8) nextPage();
      const size = Math.min(remaining, limit - cursor);
      current().push({ gap: size, at: cursor });
      cursor += size;
      remaining -= size;
    }
    start = stop;
  }

  if (hasFooter) {
    const at = info.height - footerHeight - 5;
    if (cursor > at) nextPage();
    current().push({ from: info.footerStart, to: info.footerStart + footerHeight, at });
  }
  return pages;
}
