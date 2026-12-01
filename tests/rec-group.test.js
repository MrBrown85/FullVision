/**
 * A recording by a group of more than two, on the student's page: the pure parts (s/rec-group-model.js) and the
 * screens (s/rec-group.js, s/rec-group-who.js; artboards 55 and 56). The page runs as a browser loads it.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const { ctx } = openStudentPage({ store: { 'fv-build-recordings': '1' } });
const G = ctx.RecGroupModel;
const M = ctx.RecordingModel;

const people = [
  ['me', 'You', 'You'],
  ['jk', 'Jordan Kim', 'JK'],
  ['sb', 'Sam Blackwood', 'SB'],
  ['il', 'Ines Larsen', 'IL'],
  ['ah', 'Ali Hassan', 'AH'],
  ['na', 'Noor Al-Rashid', 'NA'],
  ['mc', 'Mateo Cruz', 'MC'],
];
const members = people.map(([id, name, initials]) => ({ id, name, initials }));
const part = (id, by, speakers, extra = {}) => ({
  id,
  name: '',
  by,
  speakers,
  ms: 60000,
  keep: [[0, 60000]],
  peaks: [],
  mime: 'audio/webm',
  at: '2026-12-02T16:00:00.000Z',
  state: 'ready',
  ...extra,
});
const rec = (parts, extra = {}) => ({
  assessmentId: 'a',
  title: 'The Conscription Crisis',
  window: 'open',
  parts,
  members,
  me: 'me',
  status: 'draft',
  sentAt: null,
  sentBy: null,
  link: null,
  transcript: null,
  targetMs: null,
  targetPer: 'all',
  canUnsend: false,
  lastDevice: 'phone',
  ...extra,
});
const R = (r, extra = {}) => ({ aid: 'a', title: r.title, rec: r, uploads: [], sheet: '', renaming: '', ...extra });
const newBy = (...ids) => ids.map((id, i) => part('n' + i, id, [id], { isNew: true }));

describe('the new-parts banner', () => {
  it('says how many and from whom, for one, two, three and many names', () => {
    const b = (...ids) => G.banner(rec(newBy(...ids)));
    expect(b('sb')).toEqual({ count: 1, title: '1 New Part', from: 'Sam' });
    expect(b('sb', 'il')).toEqual({ count: 2, title: '2 New Parts', from: 'Sam and Ines' });
    expect(b('sb', 'il', 'ah').from).toBe('Sam, Ines and Ali');
    expect(b('sb', 'il', 'ah', 'na').from).toBe('Sam, Ines and 2 others');
    expect(b('sb', 'il', 'ah', 'na', 'mc')).toMatchObject({ count: 5, from: 'Sam, Ines and 3 others' });
  });
  it('names a person once however many parts they added, and ignores the student’s own and the old', () => {
    const parts = [...newBy('sb', 'sb'), part('mine', 'me', ['me'], { isNew: true }), part('old', 'il', ['il'])];
    expect(G.banner(rec(parts))).toEqual({ count: 2, title: '2 New Parts', from: 'Sam' });
    expect(G.banner(rec(parts.slice(2)))).toBe(null);
  });
  it('a group is more than two people', () => {
    expect(G.is(rec([]))).toBe(true);
    expect(G.is({ ...rec([]), members: members.slice(0, 2) })).toBe(false);
  });
});

describe('the Mine filter and the numbering', () => {
  const parts = [
    part('1', 'me', ['me']),
    part('2', 'sb', ['sb']),
    part('3', 'me', ['me', 'jk']),
    part('4', 'il', ['il']),
  ];
  it('Mine is what the student recorded, each part keeping its number in the whole', () => {
    expect(G.view(rec(parts), 'mine').map(x => [x.p.id, x.i + 1])).toEqual([
      ['1', 1],
      ['3', 3],
    ]);
    expect(G.view(rec(parts), 'all').length).toBe(4);
    expect(G.mine(rec(parts)).length).toBe(2);
  });
});

describe('the words under a part', () => {
  const who = p => G.whoLine(rec([]), p);
  it('the recorder alone is a name; the student is You', () => {
    expect(who(part('a', 'sb', ['sb']))).toBe('Sam Blackwood');
    expect(who(part('a', 'me', ['me']))).toBe('You');
    expect(who(part('a', 'il', []))).toBe('Ines Larsen');
  });
  it('two who include the recorder are named together', () => {
    expect(who(part('a', 'me', ['me', 'jk']))).toBe('You and Jordan Kim');
  });
  it('three or more say who recorded it (the recorder always speaks in their part)', () => {
    expect(who(part('a', 'ah', ['ah', 'na', 'mc']))).toBe('Recorded by Ali · Ali, Noor, Mateo');
    expect(who(part('a', 'ah', ['na', 'mc']))).toBe('Recorded by Ali · Ali, Noor, Mateo');
    expect(who(part('a', 'ah', ['na']))).toBe('Ali Hassan and Noor Al-Rashid');
  });
  it('the recorder is first in the faces and a repeat counts once', () => {
    expect(G.speakersOf(part('a', 'ah', ['na', 'ah', 'na']))).toEqual(['ah', 'na']);
  });
  it('Who’s Speaking lists the recorder, then those already ticked, then everyone else as listed', () => {
    const p = part('a', 'ah', ['ah', 'mc', 'na']);
    expect(G.whoOrder(rec([p]), p)).toEqual(['ah', 'na', 'mc', 'me', 'jk', 'sb', 'il']);
  });
  it('the status line names who changed the recording last, only when the seam says', () => {
    expect(G.changeWords(rec([]))).toBe('');
    expect(G.changeWords(rec([], { lastChange: { by: 'sb', what: 'moved', part: 'Closing' } }))).toBe(
      'Sam moved “Closing”',
    );
    expect(G.changeWords(rec([], { lastChange: { by: 'il', what: 'unsent' } }))).toBe('Ines unsent the recording');
    expect(G.changeWords(rec([], { lastChange: { by: 'il', what: 'danced' } }))).toBe('');
  });
});

describe('Your Recording for a group', () => {
  const parts = [
    part('1', 'me', ['me', 'jk'], { name: 'Opening' }),
    ...newBy('sb', 'il'),
    part('4', 'ah', ['ah', 'na', 'mc'], { name: 'Interview, Part 1' }),
  ];
  const html = (r = rec(parts), extra = {}) => ctx.RecHome.html(R(r, extra));

  it('shows the group in the header, the banner, the filter and every part with its faces', () => {
    const h = html();
    expect(h).toContain('7 People');
    expect(h).toContain('<b>2 New Parts</b> from Sam and Ines since you looked');
    expect(h).toContain('All 4 Parts');
    expect(h).toContain('Mine · 1');
    expect(h).toContain('4:00 in All');
    expect(h).toContain('4 · Interview, Part 1');
    expect(h).toContain('Recorded by Ali · Ali, Noor, Mateo · 1:00');
    expect(h).toContain('You and Jordan Kim · 1:00');
    expect(h).toContain('Speaking: Ali, Noor, Mateo');
    expect((h.match(/class="sp-rec-row sp-rec-grow/g) || []).length).toBe(4);
  });
  it('the foot has Record a Part and Send, and no Play All; Play All is the total', () => {
    const foot = html().split('<div class="sp-rec-foot')[1];
    expect(foot).toContain('Record a Part');
    expect(foot).toContain('>Send</button>');
    expect(foot).not.toContain('Play All');
    expect(foot).toContain('data-gbelow');
  });
  it('Mine lists only the student’s parts and counts only their time', () => {
    const h = html(rec(parts), { gfilter: 'mine' });
    expect((h.match(/class="sp-rec-row sp-rec-grow/g) || []).length).toBe(1);
    expect(h).toContain('1:00 in Mine');
    expect(h).not.toContain('data-handle');
  });
  it('a part’s sheet gets Who’s Speaking, and the sheet itself ticks the speakers with the recorder fixed', () => {
    expect(ctx.RecSheet.html(R(rec(parts), { sheet: '4' }))).toContain('Who’s Speaking</button>');
    const h = ctx.RecSheet.html(R(rec(parts), { sheet: '4', sheetAsk: 'who' }));
    expect(h).toContain('Ali recorded this part. Tick everyone who talks in it.');
    expect(h.match(/type="checkbox"/g).length).toBe(7);
    expect(h.match(/ checked/g).length).toBe(3);
    expect(h).toContain('Recorded It');
    expect(h).toMatch(/data-who="ah"[^>]*checked disabled/);
  });
  it('a pair keeps the screen it had, and a sent group keeps its list', () => {
    const pair = { ...rec(parts), members: members.slice(0, 2) };
    expect(html(pair)).not.toContain('sp-rec-grow');
    const sent = html(rec(parts, { status: 'sent', sentAt: '2026-12-03T22:10:00.000Z' }));
    expect(sent).toContain('sp-rec-grow');
    expect(sent).not.toContain('data-handle');
    expect(sent).not.toContain('Record a Part');
  });
  it('nothing recorded yet is the same Record Here', () => {
    expect(html(rec([]))).toContain('Record Here');
  });
  it('a hundred people and a name full of markup stay text', () => {
    const evil = {
      ...rec(parts),
      members: members.map(m => (m.id === 'ah' ? { ...m, name: '<img src=x onerror=1> Ali' } : m)),
    };
    expect(html(evil)).not.toContain('<img src=x');
  });
});

describe('the demo presets', () => {
  it('the crowd is twelve people and thirty parts, and anyone may tag who speaks', async () => {
    const rd = ctx.RecData;
    const aid = rd.demo('crowd');
    const r = await rd.load(aid);
    expect([r.members.length, r.parts.length]).toEqual([12, 30]);
    expect(r.parts.filter(p => p.isNew).length).toBe(3);
    const theirs = r.parts.find(p => p.by !== r.me);
    await rd.updatePart(aid, theirs.id, { speakers: [theirs.by, r.me] });
    expect((await rd.load(aid)).parts.find(p => p.id === theirs.id).speakers).toEqual([theirs.by, r.me]);
    await expect(rd.updatePart(aid, theirs.id, { keep: [[0, 1]] })).rejects.toThrow('not_yours');
    expect(M.total(r.parts)).toBeGreaterThan(0);
  });
});
