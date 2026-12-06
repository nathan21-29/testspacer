import assert from 'node:assert/strict';
import test from 'node:test';
import { quietCut } from '../src/detection.js';
import { gapPositions, layoutPage } from '../src/layout.js';

function page(markers, { headings = [], bands = [], height = 300, tail = 270 } = {}) {
  const rows = new Uint16Array(height * 2);
  for (const [top, bottom] of bands) rows.fill(1, top * 2, bottom * 2);
  return { height, tail, bottom: tail - 8, markers, headings, ink: { rows, scale: 2 } };
}

test('adds writing space after written prompts and before the next section heading', () => {
  const pages = [page([
    { y: 50, kind: 'main', response: 'choice' },
    { y: 80, kind: 'main', response: 'choice' },
    { y: 160, kind: 'main' },
    { y: 200, kind: 'main' },
    { y: 250, kind: 'main', response: 'choice' },
  ], {
    headings: [{ y: 30, kind: 'heading' }, { y: 140, kind: 'heading' }, { y: 230, kind: 'heading' }],
  })];
  assert.deepEqual([...gapPositions({ pages }, true)[0]], [[200, 1], [230, 1]]);
});

test('a multiple-choice-only page adds no writing space, even with subquestions on', () => {
  const pages = [page([{ y: 50, kind: 'main', response: 'choice' }, { y: 150, kind: 'main', response: 'choice' }])];
  assert.equal(gapPositions({ pages }, true)[0].size, 0);
});

test('finds clear rows before tall math and defers spacing if a boundary crosses ink', () => {
  const info = page([
    { y: 40, kind: 'main' }, { y: 134, kind: 'sub', cut: null }, { y: 200, kind: 'main' },
  ], { bands: [[97, 153]] });
  assert.equal(quietCut(info.ink, 132, 80, 135), 95);
  assert.equal(quietCut(info.ink, 132, 115, 135), null);
  assert.deepEqual([...gapPositions({ pages: [info] }, true)[0]], [[200, 2], [270, 1]]);
});

test('keeps a diagram whole when the output page fills in the middle of it', () => {
  const info = page([], { bands: [[20, 35], [110, 285]], tail: 293 });
  const layout = layoutPage(info, new Map([[92, 1], [293, 1]]), 72);
  const content = layout.flat().filter((part) => 'from' in part);
  assert.ok(content.some(({ from, to }) => from <= 110 && to >= 285));
  assert.ok(content.every(({ from, to, at }) => at + to - from <= info.height));
});

test('preserves a full-height scan when there are no clear rows', () => {
  const info = page([], { bands: [[0, 300]], tail: 300 });
  assert.deepEqual(layoutPage(info, new Map([[300, 1]]), 72), [
    [{ from: 0, to: 300, at: 0 }], [{ gap: 72, at: 25 }],
  ]);
});
