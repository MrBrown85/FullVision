/**
 * A device that cannot play a part's type gets it decoded to a WAV, and the page's policy lets no script
 * fetch a blob: address back. So the data modules that make a part's object URL tell the player which file
 * it stands for (AudioPlayer.remember), and the player's fallback decodes that file
 * (docs/plans/audio-submissions-plan.md, "The audio engine"). The fallback on a real page, through the
 * grader: e2e/audio-fallback.spec.js.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'node:vm';

const load = f => runInThisContext(appSource(new URL('../' + f, import.meta.url)), { filename: f });
[
  'shared/audio-timeline.js',
  'shared/audio-output.js',
  'shared/audio-player.js',
  's/rec-data-files.js',
  's/rec-data-split.js',
  's/rec-data.js',
].forEach(load);

const AP = () => window.AudioPlayer;
let seen = [];
const spy = () => {
  seen = [];
  const real = { remember: AP().remember, forget: AP().forget };
  AP().remember = (u, b) => (seen.push(['remember', u, b]), real.remember(u, b));
  AP().forget = u => (seen.push(['forget', u]), real.forget(u));
  return () => Object.assign(AP(), real);
};

describe('AudioOutput.playable', () => {
  const realCreate = document.createElement.bind(document);
  const realFetch = globalThis.fetch;
  const realPeaks = window.AudioPeaks;
  afterEach(() => {
    document.createElement = realCreate;
    globalThis.fetch = realFetch;
    window.AudioPeaks = realPeaks;
    delete window.__fetched;
  });
  /** A device that refuses every type, and a decoder that says what it was given. */
  const refuseAll = () => {
    document.createElement = tag => (tag === 'audio' ? { canPlayType: () => '' } : realCreate(tag));
    window.AudioPeaks = {
      decode: blob => Promise.resolve({ from: blob }),
      wav: buf => new Blob(['wav of ' + buf.from.size], { type: 'audio/wav' }),
    };
    globalThis.fetch = () => {
      window.__fetched = true;
      return Promise.reject(new TypeError('Refused to connect: connect-src'));
    };
  };

  it('decodes the remembered file of an object URL, without fetching it', async () => {
    refuseAll();
    const blob = new Blob(['opus bytes'], { type: 'audio/webm;codecs=opus' });
    const url = 'blob:http://x/part-1';
    expect(AP().remember(url, blob)).toBe(url);
    const made = [];
    const out = await window.AudioOutput.playable(url, undefined, u => made.push(u));
    expect(made).toEqual([out]);
    expect(window.__fetched).toBeUndefined();
    AP().forget(url);
  });

  it('a forgotten address is fetched, and fails as the page policy makes it fail', async () => {
    refuseAll();
    const url = 'blob:http://x/part-2';
    AP().remember(url, new Blob(['x']));
    AP().forget(url);
    await expect(window.AudioOutput.playable(url, 'audio/webm', () => {})).rejects.toThrow('connect-src');
    expect(window.__fetched).toBe(true);
  });
});

describe('the data modules remember the file behind each object URL', () => {
  it('RecData: a recorded part', async () => {
    const undo = spy();
    try {
      const aid = window.RecData.demo('none');
      const blob = new Blob(['take'], { type: 'audio/webm' });
      const p = await window.RecData.addPart(aid, { blob, mime: 'audio/webm', ms: 1000, peaks: [], name: 'One' });
      const url = (await window.RecData.urls(aid))[p.id];
      expect(seen).toEqual([['remember', url, blob]]);
    } finally {
      undo();
    }
  });

  it('RecordingData.openPart: a live file is remembered, and forgotten on release', async () => {
    const undo = spy();
    const realDemo = globalThis._isDemoSession;
    globalThis._isDemoSession = () => false;
    const blob = new Blob(['sent'], { type: 'audio/webm' });
    let released = 0;
    window.RecordingDataLive = {
      openPart: () => ({ url: 'blob:http://x/live', blob, release: () => released++ }),
    };
    try {
      const r = await window.RecordingData.openPart('c', { id: 'p' });
      expect(r.url).toBe('blob:http://x/live');
      expect(seen).toEqual([['remember', 'blob:http://x/live', blob]]);
      r.release();
      expect(seen[1]).toEqual(['forget', 'blob:http://x/live']);
      expect(released).toBe(1);
      // A live half that gives only the address is passed on as it is.
      window.RecordingDataLive = { openPart: () => ({ url: 'blob:http://x/bare', release: () => {} }) };
      expect((await window.RecordingData.openPart('c', { id: 'q' })).url).toBe('blob:http://x/bare');
      expect(seen.length).toBe(2);
    } finally {
      delete window.RecordingDataLive;
      globalThis._isDemoSession = realDemo;
      undo();
    }
  });
});
