/**
 * The soft backing track for every FullVision video, the trailer and the help
 * videos, made here so there is no music file to license (as build.mjs makes
 * its click sound): slow warm chords, a quiet plucked pattern over them and a
 * low root note, with a gentle echo.
 *
 *   musicTrack(file, seconds)   writes a 44.1 kHz stereo WAV of that length
 *
 * It is calm on purpose: it sits under a narrator, far quieter than the voice
 * (musicVolume in src/Tutorial.jsx sets how loud).
 */

import { writeFileSync } from 'node:fs';

const RATE = 44100;
const BPM = 72;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

// Each bar: the chord's notes as semitones from middle C, and its root.
const C = [0, 4, 7, 14]; // C add9
const Am = [-3, 0, 4, 7]; // A minor 7
const F = [-7, 0, 4, 9]; // F major 7
const G = [-5, 2, 7, 12]; // G sus
const Em = [-8, -1, 2, 7]; // E minor 7
const PHRASES = [
  [C, Am, F, G],
  [C, Em, F, G],
];
const ROOTS = new Map([
  [C, -24],
  [Am, -27],
  [F, -31],
  [G, -29],
  [Em, -32],
]);
const hz = semis => 261.63 * Math.pow(2, semis / 12);

// The same "random" every build, so the track never changes between renders.
let seed = 20261202;
const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

export function musicTrack(file, seconds) {
  const n = Math.ceil(seconds * RATE);
  const L = new Float32Array(n);
  const R = new Float32Array(n);

  // One note: a sine with two quiet overtones, a little apart in each ear.
  const note = (start, length, freq, gain, attack, release, pan, overtones) => {
    const a = Math.max(0, Math.floor(start * RATE));
    const b = Math.min(n, Math.floor((start + length + release) * RATE));
    const left = gain * Math.cos((pan * Math.PI) / 2);
    const right = gain * Math.sin((pan * Math.PI) / 2);
    for (let i = a; i < b; i++) {
      const t = i / RATE - start;
      const env = t < attack ? t / attack : t < length ? 1 : Math.exp(-(t - length) / (release / 4));
      const w = 2 * Math.PI * freq * t;
      const tone = Math.sin(w) + overtones * (0.5 * Math.sin(2 * w) + 0.2 * Math.sin(3 * w));
      const tone2 = Math.sin(w * 1.002) + overtones * 0.5 * Math.sin(2 * w * 1.002);
      L[i] += env * left * tone;
      R[i] += env * right * tone2;
    }
  };
  // A plucked note: quick to start, fading on its own.
  const pluck = (start, freq, gain, pan) => {
    const a = Math.max(0, Math.floor(start * RATE));
    const b = Math.min(n, a + Math.floor(2.4 * RATE));
    for (let i = a; i < b; i++) {
      const t = i / RATE - start;
      const env = Math.min(1, t / 0.012) * Math.exp(-t / 0.55);
      const w = 2 * Math.PI * freq * t;
      const tone = Math.sin(w) + 0.22 * Math.sin(2 * w) * Math.exp(-t / 0.2);
      L[i] += env * gain * Math.cos((pan * Math.PI) / 2) * tone;
      R[i] += env * gain * Math.sin((pan * Math.PI) / 2) * tone;
    }
  };

  const bars = Math.ceil(seconds / BAR);
  for (let bar = 0; bar < bars; bar++) {
    const phrase = PHRASES[Math.floor(bar / 4) % PHRASES.length];
    const chord = phrase[bar % 4];
    const t0 = bar * BAR;
    // The chord, held for the bar and fading into the next.
    chord.forEach((s, k) => note(t0, BAR - 0.4, hz(s), 0.085, 1.1, 2.2, 0.3 + 0.13 * k, 0.12));
    // Its root, low and round.
    note(t0, BAR - 0.8, hz(ROOTS.get(chord)), 0.16, 0.25, 1.6, 0.5, 0.05);
    // The plucked pattern: up through the chord an octave higher, with a rest or two.
    // It waits for the second bar, and rests for a bar at the end of each eight.
    if (bar >= 2 && bar % 8 !== 7) {
      const order = [0, 2, 1, 3, 2, 1, 3, 2];
      for (let step = 0; step < 8; step++) {
        if (step === 5 && rand() < 0.6) continue;
        if (step === 7 && rand() < 0.5) continue;
        const s = chord[order[step]] + 12;
        pluck(t0 + step * (BEAT / 2) + (rand() - 0.5) * 0.012, hz(s), 0.05 + rand() * 0.02, 0.3 + rand() * 0.4);
      }
    }
  }

  // An echo that crosses from ear to ear, darker each time round.
  const delay = Math.floor(BEAT * 0.75 * RATE);
  let lpL = 0;
  let lpR = 0;
  for (let i = delay; i < n; i++) {
    lpL += 0.25 * (R[i - delay] - lpL);
    lpR += 0.25 * (L[i - delay] - lpR);
    L[i] += 0.32 * lpL;
    R[i] += 0.32 * lpR;
  }
  // Soften the top, fade in and out, and bring the loudest moment to 0.8.
  let sL = 0;
  let sR = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    sL += 0.45 * (L[i] - sL);
    sR += 0.45 * (R[i] - sR);
    const t = i / RATE;
    const fade = Math.min(1, t / 1.5, (seconds - t) / 3.5);
    L[i] = sL * Math.max(0, fade);
    R[i] = sR * Math.max(0, fade);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  const k = peak > 0 ? (0.8 / peak) * 32767 : 0;
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(L[i] * k), 44 + i * 4);
    buf.writeInt16LE(Math.round(R[i] * k), 46 + i * 4);
  }
  writeFileSync(file, buf);
}
