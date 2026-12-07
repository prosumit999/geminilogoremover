import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFile, outputName } from '../src/validation.js';
test('validates type and per-image size without a batch limit', () => {
  assert.equal(validateFile({ type: 'image/png', size: 12 }), '');
  assert.ok(validateFile({ type: 'text/plain', size: 12 }));
  assert.ok(validateFile({ type: 'image/png', size: 20 * 1024 * 1024 + 1 }));
  assert.ok(validateFile({ type: 'image/png', size: 0 }));
});
test('labels unchanged originals and uses the encoded type', () => {
  assert.equal(outputName('my.photo.jpeg', 'image/jpeg', 'removed'), 'my.photo-clean.jpg');
  assert.equal(outputName('my.photo.png', 'image/png', 'not-detected'), 'my.photo-original.png');
});
