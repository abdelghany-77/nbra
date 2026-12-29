import type { VocalSynthProfile } from '../types/audio';

const VOWEL_FORMANTS: Record<VocalSynthProfile['vowel'], [number, number, number]> = {
  ah: [730, 1090, 2440],
  oh: [570, 840, 2410],
  oo: [300, 870, 2240],
  mm: [280, 950, 2200],
};

function encodeWavPcm16(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Synthesizes a serene, pure human vocal-formant acapella phrase (zero instruments)
 * as a real playable & downloadable WAV audio Blob.
 */
export function generatePureVocalWavBlob(
  profile: VocalSynthProfile,
  durationSeconds = 24
): Blob {
  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * durationSeconds);
  const out = new Float32Array(totalSamples);
  const [f1, f2] = VOWEL_FORMANTS[profile.vowel] ?? VOWEL_FORMANTS.ah;

  const beatSec = 60 / Math.max(40, Math.min(110, profile.bpm));
  const noteDurSec = beatSec * 2;
  const notes = profile.notes.length > 0 ? profile.notes : [220, 246.94, 261.63, 220];
  const layers = Math.max(1, Math.min(3, profile.layers));

  // Harmony intervals (unison, gentle fifth/octave human choir layers)
  const layerRatios = layers === 1 ? [1] : layers === 2 ? [1, 1.5] : [0.5, 1, 1.25];

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const noteIdx = Math.floor(t / noteDurSec) % notes.length;
    const localT = t % noteDurSec;
    const freq = notes[noteIdx];

    // Smooth human breath envelope per vocal phrase
    const attack = Math.min(1, localT / 0.28);
    const release = Math.min(1, (noteDurSec - localT) / 0.35);
    const envelope = Math.sin((Math.PI / 2) * attack) * Math.sin((Math.PI / 2) * release);

    // Subtle natural vocal vibrato (5.2 Hz)
    const vibrato = 1 + 0.008 * Math.sin(2 * Math.PI * 5.2 * t);

    let sample = 0;
    for (let l = 0; l < layerRatios.length; l += 1) {
      const f0 = freq * layerRatios[l] * vibrato;
      const weight = l === 1 ? 0.55 : l === 0 ? 0.75 : 0.35;

      // Sum harmonics shaped by vocal tract formant resonance peaks
      let voice = 0;
      for (let h = 1; h <= 6; h += 1) {
        const hf = f0 * h;
        const d1 = (hf - f1) / 260;
        const d2 = (hf - f2) / 380;
        const formantGain = Math.exp(-0.5 * d1 * d1) + 0.55 * Math.exp(-0.5 * d2 * d2);
        voice += (Math.sin(2 * Math.PI * hf * t) * (0.28 + formantGain)) / (h * 0.85);
      }
      sample += voice * weight;
    }

    // Global fade-in / fade-out
    const globalFadeIn = Math.min(1, t / 0.5);
    const globalFadeOut = Math.min(1, (durationSeconds - t) / 0.8);
    out[i] = sample * envelope * globalFadeIn * globalFadeOut * 0.24;
  }

  return encodeWavPcm16(out, sampleRate);
}
