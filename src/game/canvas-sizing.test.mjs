import assert from 'node:assert/strict';
import test from 'node:test';
import { getCanvasPixelRatio } from './canvas-sizing.ts';

test('keeps normal high-DPI canvases at the supported device scale', () => {
  assert.equal(getCanvasPixelRatio(390, 844, 3), 2);
});

test('reduces scale when a large mobile canvas exceeds the pixel budget', () => {
  const ratio = getCanvasPixelRatio(1440, 3200, 2, 4_194_304);
  assert.ok(ratio < 1);
  assert.ok(1440 * 3200 * ratio * ratio <= 4_194_304 + 1);
});

test('handles invalid dimensions and device scale without NaN', () => {
  assert.equal(getCanvasPixelRatio(Number.NaN, Infinity, Number.NaN), 1);
});

test('honours a custom pixel budget', () => {
  assert.equal(getCanvasPixelRatio(100, 100, 2, 10_000), 1);
});
