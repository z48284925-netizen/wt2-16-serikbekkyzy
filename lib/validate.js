import { TIME_SIGNATURES } from './calculator.js';

const ALLOWED_SIGNATURES = Object.keys(TIME_SIGNATURES);

function parseStrictNumber(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  if (typeof raw !== 'string') {
    return NaN;
  }
  const trimmed = raw.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    return NaN;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

export function validateInput(rawInput = {}) {
  const errors = {};

  const rawBpm = rawInput.bpm ?? '';
  const rawTimeSignature =
    typeof rawInput.timeSignature === 'string'
      ? rawInput.timeSignature.trim()
      : '';
  const rawBars = rawInput.bars ?? '';

  const bpm = parseStrictNumber(rawBpm);
  if (Number.isNaN(bpm)) {
    errors.bpm = 'BPM must be a valid number between 40 and 240';
  } else if (bpm < 40 || bpm > 240) {
    errors.bpm = 'BPM must be between 40 and 240';
  }

  if (!rawTimeSignature) {
    errors.timeSignature = 'Time signature is required';
  } else if (!ALLOWED_SIGNATURES.includes(rawTimeSignature)) {
    errors.timeSignature = 'Time signature must be one of: 4/4, 3/4, 6/8';
  }

  const bars = parseStrictNumber(rawBars);
  if (Number.isNaN(bars) || !Number.isInteger(bars)) {
    errors.bars = 'Bars must be an integer between 1 and 128';
  } else if (bars < 1 || bars > 128) {
    errors.bars = 'Bars must be between 1 and 128';
  }

  const preserved = {
    bpm: String(rawBpm),
    timeSignature: typeof rawInput.timeSignature === 'string' ? rawInput.timeSignature : '',
    bars: String(rawBars)
  };

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      values: preserved,
      errors
    };
  }

  return {
    ok: true,
    values: {
      bpm,
      timeSignature: rawTimeSignature,
      bars
    },
    errors: {}
  };
}