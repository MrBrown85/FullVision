import { describe, expect, it, beforeAll } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';

const load = file => runInThisContext(appSource(file), { filename: file });

/* Check With a Transcript on the student page (slice A10c): the arithmetic and the drawing, apart from the page. */
let X;
beforeAll(() => {
  load('s/rec-transcript-model.js');
  X = window.RecTranscriptModel;
});

const part = (id, ms, extra) => Object.assign({ id, name: '', by: 'me', ms, keep: [[0, ms]] }, extra);

describe('the class language', () => {
  it('is French for a French Immersion class, English for the rest', () => {
    expect(X.langFor('Français 8')).toBe('fr');
    expect(X.langFor('French Immersion Science 9')).toBe('fr');
    expect(X.langFor('Science 8')).toBe('en');
    expect(X.langFor('')).toBe('en');
    expect(X.langFor(undefined)).toBe('en');
    expect(X.langName('fr')).toBe('French');
    expect(X.langName('xx')).toBe('English');
  });
});

describe('what the device is called', () => {
  it('says Phone, iPad, Tablet or Computer', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
    const ipadOs = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
    expect(X.deviceWord({ ua: iphone, touch: 5 })).toBe('Phone');
    expect(X.deviceWord({ ua: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', touch: 5 })).toBe('iPad');
    expect(X.deviceWord({ ua: ipadOs, platform: 'MacIntel', touch: 5 })).toBe('iPad');
    expect(X.deviceWord({ ua: ipadOs, platform: 'MacIntel', touch: 0 })).toBe('Computer');
    expect(X.deviceWord({ ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari', touch: 5 })).toBe('Phone');
    expect(X.deviceWord({ ua: 'Mozilla/5.0 (Linux; Android 14; SM-X900) Safari', touch: 5 })).toBe('Tablet');
    expect(X.deviceWord({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', touch: 0 })).toBe('Computer');
    expect(X.deviceWord({})).toBe('Computer');
  });
});

describe('the progress of a run', () => {
  it('counts real bytes while the tools come down, then the parts finished', () => {
    let st = { index: 1, count: 3 };
    expect(X.percent(st)).toBe(0);
    st = X.fold(st, { stage: 'model', loaded: 47e6, total: 94e6 });
    expect(st.downloading).toBe(true);
    expect(X.percent(st)).toBe(50);
    st = X.fold(st, { stage: 'model', loaded: 94e6, total: 94e6 });
    expect(st.downloading).toBe(false);
    st = X.fold(st, { stage: 'part', index: 2, count: 3 });
    expect(X.percent(st)).toBe(33);
    expect(st.total).toBe(94e6);
  });
  it('names the part being written, or the piece when it has no name', () => {
    const parts = [part('a', 1000, { name: 'Opening' }), part('b', 1000, { name: '' })];
    expect(X.writing({ index: 1, count: 2 }, parts, 'The Crisis')).toEqual({
      what: 'Writing Out Opening',
      of: 'Part 1 of 2',
    });
    expect(X.writing({ index: 2, count: 2 }, parts, 'The Crisis').what).toBe('Writing Out The Crisis');
    expect(X.writing({ index: 1, count: 1 }, parts.slice(0, 1), '').of).toBe('');
  });
  it('rounds megabytes the way the engine says them', () => {
    expect(X.mb(94e6)).toBe('94 MB');
    expect(X.mb(10)).toBe('1 MB');
  });
});

describe('the transcript by part', () => {
  const rec = { me: 'me', members: [{ id: 'me' }], parts: [part('a', 4000, { name: 'Opening' }), part('b', 3000)] };
  const t = {
    lines: [
      { at: 500, part: 'a', text: 'Hello.' },
      { at: 2000, part: 'a', text: 'Second.' },
      { at: 4500, part: 'b', text: 'Third.' },
      { at: 9000, part: 'gone', text: 'Not here.' },
    ],
  };
  it('puts each part first with where it starts, and drops a line whose part is gone', () => {
    const s = X.sections(rec, t, window.RecordingModel);
    expect(s.map(x => [x.part.id, x.start, x.lines.length])).toEqual([
      ['a', 0, 2],
      ['b', 4000, 1],
    ]);
  });
  it('lights the last line that has begun, and none before the first', () => {
    const lines = t.lines;
    expect(X.litIndex(lines, 0)).toBe(-1);
    expect(X.litIndex(lines, 500)).toBe(0);
    expect(X.litIndex(lines, 3999)).toBe(1);
    expect(X.litIndex(lines, 99999)).toBe(3);
    expect(X.litIndex([], 10)).toBe(-1);
  });
  it('knows the parts changed: a cut, a move or a new part', () => {
    const a = X.signature(rec.parts);
    expect(X.signature(rec.parts.slice())).toBe(a);
    expect(X.signature([rec.parts[1], rec.parts[0]])).not.toBe(a);
    expect(X.signature([Object.assign({}, rec.parts[0], { keep: [[0, 1000]] }), rec.parts[1]])).not.toBe(a);
    expect(X.signature(rec.parts.concat([part('c', 100)]))).not.toBe(a);
  });
});

describe('the screens', () => {
  let V;
  beforeAll(() => {
    load('s/rec-ui.js');
    load('s/rec-transcript-view.js');
    V = window.RecTranscriptView;
  });
  const rec = {
    me: 'me',
    members: [{ id: 'me', name: 'Me' }],
    parts: [part('a', 4000, { name: 'Open <b>ing' })],
  };
  it('draws the transcript with the sentences escaped and every line a button', () => {
    const tr = {
      lang: 'en',
      send: false,
      transcript: { lines: [{ at: 100, part: 'a', text: '<img src=x onerror=alert(1)> Hello.' }] },
    };
    const html = V.transcript({ rec }, tr);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('Open &lt;b&gt;ing');
    expect(html).toContain('data-act="rec-tr-line"');
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('Send With My Recording');
    expect(html).toContain('Done Checking');
    expect(V.transcript({ rec }, Object.assign({}, tr, { send: true }))).toContain('aria-checked="true"');
  });
  it('says one plain sentence on a failure, with the way back', () => {
    const html = V.failed('The transcript tools didn’t finish downloading.', true);
    expect(html).toContain('didn’t finish downloading');
    expect(html).toContain('Try Again');
    expect(html).toContain('Back to Your Recording');
    expect(V.failed('No.', false)).not.toContain('Try Again');
  });
  it('shows the bytes so far, never a number of its own', () => {
    const v = { phase: 'making', downloading: true, loaded: 31e6, total: 94e6, index: 1, count: 3, parts: [] };
    const html = V.making(v, [part('a', 100, { name: 'Opening' })], 'T');
    expect(html).toContain('31 of 94 MB · First Time Only');
    expect(html).toContain('aria-valuenow="32"');
    const after = V.making(
      { ...v, downloading: false, loaded: 94e6, fetched: true },
      [part('a', 1, { name: 'Opening' })],
      'T',
    );
    expect(after).toContain('94 MB · First Time Only');
    expect(after).toContain('Writing Out Opening');
    expect(after).toContain('Part 1 of 3');
  });
});
