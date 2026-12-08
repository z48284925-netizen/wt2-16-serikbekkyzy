import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTempoAndDelay } from '../lib/calculator.js';

describe('Variant 16 calculator (calculateTempoAndDelay)', () => {
  it('calculates typical 4/4 tempo at 120 BPM over 4 bars', () => {
    const res = calculateTempoAndDelay({ bpm: 120, timeSignature: '4/4', bars: 4 });
    assert.equal(res.msPerBeat, 500);
    assert.deepEqual(res.delaysMs, {
      quarter: 500,
      eighth: 250,
      sixteenth: 125,
      dottedEighth: 375
    });
    assert.equal(res.barLengthSeconds, 2);
    assert.equal(res.totalLengthSeconds, 8);
    assert.equal(res.category, 'moderate');
  });

  it('calculates typical 6/8 tempo at 90 BPM over 2 bars', () => {
    const res = calculateTempoAndDelay({ bpm: 90, timeSignature: '6/8', bars: 2 });
    assert.equal(res.msPerBeat, 333.33);
    assert.deepEqual(res.delaysMs, {
      quarter: 666.67,
      eighth: 333.33,
      sixteenth: 166.67,
      dottedEighth: 500
    });
    assert.equal(res.barLengthSeconds, 2);
    assert.equal(res.totalLengthSeconds, 4);
    assert.equal(res.category, 'moderate');
  });

  it('handles minimum boundary BPM 40 and slow category', () => {
    const res = calculateTempoAndDelay({ bpm: 40, timeSignature: '3/4', bars: 1 });
    assert.equal(res.category, 'slow');
    assert.equal(res.msPerBeat, 1500);
    assert.equal(res.barLengthSeconds, 4.5);
    assert.equal(res.totalLengthSeconds, 4.5);
  });

  it('handles maximum boundary BPM 240 and fast category', () => {
    const res = calculateTempoAndDelay({ bpm: 240, timeSignature: '4/4', bars: 8 });
    assert.equal(res.category, 'fast');
    assert.equal(res.msPerBeat, 250);
    assert.equal(res.barLengthSeconds, 1);
    assert.equal(res.totalLengthSeconds, 8);
  });

  it('handles category boundary 80 BPM as moderate', () => {
    const res = calculateTempoAndDelay({ bpm: 80, timeSignature: '4/4', bars: 1 });
    assert.equal(res.category, 'moderate');
    assert.equal(res.msPerBeat, 750);
  });

  it('handles category boundary 130 BPM as moderate', () => {
    const res = calculateTempoAndDelay({ bpm: 130, timeSignature: '4/4', bars: 1 });
    assert.equal(res.category, 'moderate');
  });

  it('classifies 131 BPM as fast', () => {
    const res = calculateTempoAndDelay({ bpm: 131, timeSignature: '4/4', bars: 1 });
    assert.equal(res.category, 'fast');
  });
});