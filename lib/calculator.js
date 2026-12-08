const TIME_SIGNATURES = {
  '4/4': { beatsPerBar: 4, beatUnit: 4, label: '4/4 (Standard)' },
  '3/4': { beatsPerBar: 3, beatUnit: 4, label: '3/4 (Waltz)' },
  '6/8': { beatsPerBar: 6, beatUnit: 8, label: '6/8 (Compound)' }
};

function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function calculateTempoAndDelay({ bpm, timeSignature, bars }) {
  const sig = TIME_SIGNATURES[timeSignature];
  if (!sig) {
    throw new Error('Unsupported time signature');
  }

  const quarterNoteMs = 60000 / bpm;

  
  const msPerBeatExact =
    sig.beatUnit === 8 ? quarterNoteMs / 2 : quarterNoteMs;

  const delay1_4_Exact = quarterNoteMs;
  const delay1_8_Exact = quarterNoteMs / 2;
  const delay1_16_Exact = quarterNoteMs / 4;
  const delayDotted1_8_Exact = delay1_8_Exact * 1.5;

  const barLengthSecExact = (msPerBeatExact * sig.beatsPerBar) / 1000;
  const totalLengthSecExact = barLengthSecExact * bars;

  let tempoCategory = 'moderate';
  let tempoLabel = 'Moderate (Groove)';
  if (bpm < 80) {
    tempoCategory = 'slow';
    tempoLabel = 'Slow (Ambient / Ballad)';
  } else if (bpm > 130) {
    tempoCategory = 'fast';
    tempoLabel = 'Fast (Upbeat / Energetic)';
  }

  return {
    msPerBeat: roundTo(msPerBeatExact, 2),
    delaysMs: {
      quarter: roundTo(delay1_4_Exact, 2),
      eighth: roundTo(delay1_8_Exact, 2),
      sixteenth: roundTo(delay1_16_Exact, 2),
      dottedEighth: roundTo(delayDotted1_8_Exact, 2)
    },
    barLengthSeconds: roundTo(barLengthSecExact, 3),
    totalLengthSeconds: roundTo(totalLengthSecExact, 3),
    category: tempoCategory,
    categoryLabel: tempoLabel
  };
}

export { TIME_SIGNATURES };