/**
 * The squeeze's resampler (shared/audio-squeeze-resample.js, slice A12): lengths in any slicing, the sound kept,
 * and the two faults the review measured in the first, linear one, now held below -60 dB: the image an 8 kHz
 * file's tone leaves above 4 kHz going up, and the fold-back of a tone above 24 kHz coming down from 96 kHz.
 */
import { appSource } from './helpers/app-source.js';
import { describe, expect, it } from 'vitest';
import { runInThisContext } from 'node:vm';

globalThis.self = globalThis;
runInThisContext(appSource(new URL('../shared/audio-squeeze-resample.js', import.meta.url)));
const { Resampler } = globalThis.AudioSqueezeResample;

const sine = (hz, rate, n, amp = 1) =>
  Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
/** Runs x through a resampler in slices of the given sizes, flush included. */
function run(x, from, sizes = [4096]) {
  const r = new Resampler(from);
  const out = [];
  for (let at = 0, k = 0; at < x.length; k++) {
    const n = sizes[k % sizes.length];
    out.push(...r.push(x.subarray(at, at + n)));
    at += n;
  }
  out.push(...r.flush());
  return Float32Array.from(out);
}
/** The level of `hz` in y (48 kHz), in dB against a full-scale sine, over the middle (away from the ends), Hann-windowed. */
function level(y, hz) {
  const a = Math.floor(y.length * 0.2);
  const n = Math.floor(y.length * 0.6);
  let re = 0;
  let im = 0;
  let w = 0;
  for (let i = 0; i < n; i++) {
    const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    const ph = (2 * Math.PI * hz * (a + i)) / 48000;
    re += y[a + i] * win * Math.cos(ph);
    im += y[a + i] * win * Math.sin(ph);
    w += win;
  }
  return 20 * Math.log10((2 * Math.hypot(re, im)) / w);
}

describe('Resampler', () => {
  it('passes 48 kHz through untouched', () => {
    const x = sine(440, 48000, 1000);
    expect(new Resampler(48000).push(x)).toBe(x);
  });

  it('gives the input’s length at 48 kHz, the same in any slices', () => {
    for (const from of [8000, 16000, 22050, 44100, 96000]) {
      const x = sine(300, from, from * 2 + 17);
      const whole = run(x, from, [x.length]);
      const sliced = run(x, from, [1, 7, 1000, 333, 4096]);
      expect(whole.length).toBe(Math.round((x.length * 48000) / from));
      expect(sliced.length).toBe(whole.length);
      sliced.forEach((v, i) => expect(Math.abs(v - whole[i])).toBeLessThan(1e-4));
    }
  });

  it('keeps the sound: a 1 kHz tone from 44.1 kHz is within 0.1 dB, and in the right place', () => {
    const y = run(sine(1000, 44100, 44100), 44100);
    expect(Math.abs(level(y, 1000))).toBeLessThan(0.1);
    const want = sine(1000, 48000, y.length);
    let err = 0;
    for (let i = 4800; i < y.length - 4800; i++) err = Math.max(err, Math.abs(y[i] - want[i]));
    expect(err).toBeLessThan(0.002);
  });

  it('going up from 8 kHz: a 1 kHz tone leaves no image at 7 kHz (below -60 dB)', () => {
    const y = run(sine(1000, 8000, 16000), 8000);
    const image = level(y, 7000);
    console.log(
      '8 kHz → 48 kHz, 1 kHz tone: image at 7 kHz',
      image.toFixed(1),
      'dB; tone',
      level(y, 1000).toFixed(2),
      'dB',
    );
    expect(image).toBeLessThan(-60);
    expect(Math.abs(level(y, 1000))).toBeLessThan(0.1);
  });

  it('coming down from 96 kHz: a 30 kHz tone does not fold back to 18 kHz (below -60 dB)', () => {
    const y = run(sine(30000, 96000, 96000), 96000);
    const fold = level(y, 18000);
    console.log('96 kHz → 48 kHz, 30 kHz tone: fold-back at 18 kHz', fold.toFixed(1), 'dB');
    expect(fold).toBeLessThan(-60);
    expect(Math.abs(level(run(sine(1000, 96000, 96000), 96000), 1000))).toBeLessThan(0.1);
  });
});
