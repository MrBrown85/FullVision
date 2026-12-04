import { describe, expect, it } from 'vitest';

const X = window.RecCardModel;
const M = window.RecordingModel;
const part = (id, ms, extra) =>
  Object.assign({ id, name: '', by: 'me', speakers: ['me'], ms, mime: 'audio/webm' }, extra);

describe('which card a recording gets', () => {
  const rec = (status, extra) => Object.assign({ status, window: 'open', parts: [part('a', 1000)] }, extra);
  it('nothing recorded is the page’s own Hand In My Work', () => {
    expect(X.stateOf({ status: 'none', parts: [] })).toBe('none');
    expect(X.stateOf({ status: 'draft', window: 'open', parts: [] })).toBe('none');
    expect(X.stateOf(null)).toBe('none');
  });
  it('a saved recording is unfinished, or has news when a partner added a part', () => {
    expect(X.stateOf(rec('draft'), 0)).toBe('unfinished');
    expect(X.stateOf(rec('draft'), 1)).toBe('partner');
  });
  it('past the due date it is late; closed it is closed, whatever the news', () => {
    expect(X.stateOf(rec('draft', { window: 'late' }), 1)).toBe('late');
    expect(X.stateOf(rec('draft', { window: 'closed' }), 1)).toBe('closed');
  });
  it('sent, returned and revise keep their own', () => {
    expect(X.stateOf(rec('sent', { window: 'late' }))).toBe('sent');
    expect(X.stateOf(rec('returned'))).toBe('returned');
    expect(X.stateOf(rec('revise'))).toBe('revise');
  });
});

describe('a teacher’s level-click mark is not a comment', () => {
  const list = [
    { id: 'c2', at: 9000, crit: 'b', text: 'Say more.' },
    { id: 'mk-1', at: 2000, crit: 'a', text: '' },
    { id: 'c1', at: 1000, crit: 'a', text: 'Clear.' },
    { id: 'x', at: 5000, crit: 'c', text: '', mark: true },
    { id: 'mk-2', at: 7000, crit: 'b', text: 'A mark with words is a comment.' },
  ];
  it('splits by id or flag, and only when the text is empty; both in time order', () => {
    const s = X.split(list);
    expect(s.comments.map(c => c.id)).toEqual(['c1', 'mk-2', 'c2']);
    expect(s.marks.map(c => c.id)).toEqual(['mk-1', 'x']);
  });
  it('a criterion plays from its mark, else its first comment, else nowhere', () => {
    const s = X.split(list);
    expect(X.momentOf('a', s)).toBe(2000);
    expect(X.momentOf('b', s)).toBe(7000);
    expect(X.momentOf('c', s)).toBe(5000);
    expect(X.momentOf('zzz', s)).toBe(null);
    expect(X.momentOf('b', X.split([{ id: 'c', at: 300, crit: 'b', text: 'x' }]))).toBe(300);
  });
  it('an empty or missing list is fine', () => {
    expect(X.split(undefined)).toEqual({ comments: [], marks: [] });
  });
});

describe('the comment under the playhead', () => {
  const comments = [
    { id: 'a', at: 1000 },
    { id: 'b', at: 5000 },
  ];
  it('lights the last comment at or before the time, and none before the first', () => {
    expect(X.activeAt(comments, 0)).toBe(null);
    expect(X.activeAt(comments, 999)).toBe(null);
    expect(X.activeAt(comments, 1000).id).toBe('a');
    expect(X.activeAt(comments, 4999).id).toBe('a');
    expect(X.activeAt(comments, 5000).id).toBe('b');
    expect(X.activeAt(comments, 99999).id).toBe('b');
  });
});

describe('comments on a part', () => {
  const parts = [part('p1', 4000), part('p2', 6000), part('p3', 2000)];
  const comments = [
    { id: 'a', at: 0 },
    { id: 'b', at: 3999 },
    { id: 'c', at: 4000 },
    { id: 'd', at: 12000 },
  ];
  it('goes by where the part sits on the whole timeline; the end belongs to the last part', () => {
    expect(X.onPart(comments, parts, 'p1').map(c => c.id)).toEqual(['a', 'b']);
    expect(X.onPart(comments, parts, 'p2').map(c => c.id)).toEqual(['c']);
    expect(X.onPart(comments, parts, 'p3').map(c => c.id)).toEqual(['d']);
    expect(X.onPart(comments, parts, 'nope')).toEqual([]);
  });
  it('counts in words', () => {
    expect(X.countWords(0)).toBe('No Comments');
    expect(X.countWords(1)).toBe('1 Comment');
    expect(X.countWords(2)).toBe('2 Comments');
  });
  it('a part is redone when it was recorded after the piece came back', () => {
    expect(X.redone({ at: '2026-12-05T10:00:00Z' }, '2026-12-04T10:00:00Z')).toBe(true);
    expect(X.redone({ at: '2026-12-03T10:00:00Z' }, '2026-12-04T10:00:00Z')).toBe(false);
    expect(X.redone({ at: '2026-12-05T10:00:00Z' }, null)).toBe(false);
    expect(M.total(parts)).toBe(12000);
  });
});

describe('dates in the class’s zone', () => {
  const zone = 'Etc/GMT+8'; // fixed UTC-8: no daylight-time rule can move the expected words
  it('says the day and the clock as the cards do', () => {
    expect(X.dayWords('2026-12-05')).toBe('Sat, Dec 5');
    expect(X.shortDay('2026-12-12')).toBe('Dec 12');
    // 2026-12-03 03:40 UTC is Dec 2, 7:40 p.m. in Vancouver.
    expect(X.clock('2026-12-03T03:40:00Z', zone)).toBe('7:40 p.m.');
    expect(X.clock('2026-12-03T20:05:00Z', zone)).toBe('12:05 p.m.');
    expect(X.clock('2026-12-03T08:00:00Z', zone)).toBe('12:00 a.m.');
  });
  it('reads a day in the zone, not in UTC', () => {
    expect(X.dayIn('2026-12-03T03:40:00Z', zone)).toBe('2026-12-02');
    expect(X.dayIn('2026-12-03T03:40:00Z', 'UTC')).toBe('2026-12-03');
  });
  it('Today, Yesterday, a weekday inside a week, then the date', () => {
    const now = '2026-12-03T22:00:00Z'; // Thu Dec 3, 2 p.m. in Vancouver
    expect(X.whenWords('2026-12-03T04:14:00Z', now, zone)).toBe('Yesterday, 8:14 p.m.');
    expect(X.whenWords('2026-12-03T20:14:00Z', now, zone)).toBe('Today, 12:14 p.m.');
    expect(X.whenWords('2026-12-01T03:40:00Z', now, zone)).toBe('Mon, 7:40 p.m.');
    expect(X.whenWords('2026-11-20T18:02:00Z', now, zone)).toBe('Nov 20, 10:02 a.m.');
    expect(X.whenWords('nonsense', now, zone)).toBe('');
  });
  it('mixes a colour toward white', () => {
    expect(X.lighten('#0066cc')).toBe('#b3d1f0');
    expect(X.lighten('nope')).toBe('#b9d3f0');
  });
});
