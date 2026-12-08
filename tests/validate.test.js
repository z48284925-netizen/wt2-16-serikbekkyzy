import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateInput } from '../lib/validate.js';

const valid = { bpm: '120', timeSignature: '4/4', bars: '4' };

test('valid input is converted to numbers', () => {
  assert.deepEqual(validateInput(valid), {
    ok: true, values: { bpm: 120, timeSignature: '4/4', bars: 4 }, errors: {}
  });
});

test('decimal BPM and input boundaries are accepted', () => {
  for (const bpm of ['40', '120.5', '240']) {
    assert.equal(validateInput({ ...valid, bpm, bars: '128' }).ok, true);
  }
});

test('all invalid fields are reported and their values retained', () => {
  const input = { bpm: '241', timeSignature: '9/8', bars: '2.5' };
  const checked = validateInput(input);
  assert.equal(checked.ok, false);
  assert.deepEqual(Object.keys(checked.errors), ['bpm', 'timeSignature', 'bars']);
  assert.deepEqual(checked.values, input);
});

test('missing, non-decimal and out-of-range values are rejected', () => {
  for (const bpm of ['', ' ', 'NaN', 'Infinity', '0x78', '39', '241']) {
    assert.equal(validateInput({ ...valid, bpm }).ok, false);
  }
  for (const bars of ['', '0', '129', '2.5']) {
    assert.equal(validateInput({ ...valid, bars }).ok, false);
  }
  assert.equal(validateInput({}).ok, false);
});
