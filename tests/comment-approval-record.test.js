/**
 * What an approved comment was built from, kept with it (term_rating.draft_meta), and what that says once a mark or one of
 * the class's sentences has changed since (CommentBank.draftMeta, staleness, keepApproved).
 *
 * - The record keeps sentence ids, slot values, the class sentences used and a hash of the facts.
 * - A sentence is flagged only when a value it claims has changed, with the sentence that is true now. Approved text is
 *   never changed without the teacher's click.
 *
 * How the record is saved: tests/comment-saved-fields.test.js.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { linesOf } from '../features/reporting/model/desk.ts';
import { compose } from '../features/reporting/model/rows.ts';
import { rowsOfDraft } from './helpers/comment-rows.js';

// A class of its own per test.
let CID = 'course-marks-changed';
let classes = 0;
const TERM = 'term-1';
const PRI = { id: 'stu-pri', firstName: 'Priya', lastName: 'Nandi', pronouns: 'she/her' };
const MAT = { id: 'stu-mat', firstName: 'Mateo', lastName: 'Silva', pronouns: 'he/him' };
const secs = ['Evidence', 'Perspective', 'Significance'];
const CLOSING = 'Thank you for a good start to the year.';
const APPROVED_AT = '2026-10-28T18:00:00.000Z';

beforeAll(loadCommentEngine);
afterAll(() => {
  for (let i = 1; i <= classes; i++) delete COURSES['course-marks-changed-' + i];
});

/* History 12, ten tasks; Priya has Task 4 and Task 8 labelled Missing. */
function seed() {
  CID = 'course-marks-changed-' + ++classes;
  COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
  _cache.students[CID] = [Object.assign({}, PRI), Object.assign({}, MAT)];
  _cache.learningMaps[CID] = {
    sections: secs.map((n, i) => ({ id: 'sec' + i, name: n, shortName: n, tags: [{ id: 't' + i, label: n }] })),
  };
  _cache.categories[CID] = [];
  _cache.assessments[CID] = Array.from({ length: 10 }, (_, i) => ({
    id: 'a' + i,
    title: 'Task ' + (i + 1),
    scoreMode: 'proficiency',
    tagIds: ['t' + (i % 3)],
    type: 'summative',
    date: '2026-10-' + String(i + 1).padStart(2, '0'),
  }));
  const levels = [4, 3, 3];
  const missing = ['a3', 'a7'];
  const rows = sid =>
    _cache.assessments[CID].filter(a => !(sid === PRI.id && missing.indexOf(a.id) >= 0)).map(a => ({
      assessmentId: a.id,
      tagId: a.tagIds[0],
      score: levels[Number(a.tagIds[0].slice(1))],
      date: a.date,
    }));
  _cache.scores[CID] = { [PRI.id]: rows(PRI.id), [MAT.id]: rows(MAT.id) };
  const st = {};
  missing.forEach(aid => (st[PRI.id + ':' + aid] = 'NS'));
  _cache.statuses[CID] = st;
  _cache.overrides[CID] = {};
  _cache.courseConfigs[CID] = {};
  _cache.observations[CID] = {};
  _cache.reflections[CID] = {};
  _cache.termRatings[CID] = {};
  _cache.reportConfig[CID] = null;
  localStorage.removeItem('gb-report-config-' + CID);
  saveReportConfig(CID, { commentSettings: { closing: CLOSING } });
  clearProfCache();
}
/* Task 4 is handed in and marked. */
function markTask4() {
  delete _cache.statuses[CID][PRI.id + ':a3'];
  _cache.scores[CID][PRI.id].push({ assessmentId: 'a3', tagId: 't0', score: 4, date: '2026-10-04' });
  clearProfCache();
}
const facts = (termId = TERM) => CommentBank.facts(CID, PRI, termId);
/* Priya's draft (the probe seed gives grade, best piece, strengths, habits,
   not handed in, next step, home, closing) and its sentences, as Write
   Comments keeps them (own) and as the record takes them (rows). */
function drafted() {
  const f = facts();
  const ctx = CommentBank.context(f, {});
  // The first seed from 5 whose draft uses the plan's own Not Handed In
  // sentence (m01) rather than one of its frames (m02-m21), so the record's
  // values can be checked by wording (NH_BEFORE, NH_AFTER).
  let seed = 5;
  while (!CommentBank.draft(ctx, { seed }).ids.includes('m01')) seed++;
  const d = CommentBank.draft(ctx, { seed });
  return { f, d, own: rowsOfDraft(d, ctx), rows: linesOf(rowsOfDraft(d, ctx)) };
}

const NH_BEFORE = 'Two assignments are not handed in: “Task 4” and “Task 8.”';
const NH_AFTER = 'One assignment is not handed in: “Task 8.”';

describe('the record kept with an approval (CommentBank.draftMeta)', () => {
  beforeEach(seed);
  it('keeps each sentence’s id, part, step, text and Edited, the slot values, the class sentences used and the facts hash', () => {
    const { f, d, rows } = drafted();
    const meta = CommentBank.draftMeta(rows, f, { approvedAt: APPROVED_AT });
    expect(meta.sentences.map(x => x.id)).toEqual(d.ids);
    expect(meta.sentences.map(x => x.text)).toEqual(d.sentences.map(x => x.text));
    expect(meta.sentences.every(x => x.edited === false && x.part && x.step)).toBe(true);
    const nh = meta.sentences.find(x => x.step === 'notHandedIn');
    expect(nh.values.missingWork).toBe(NH_BEFORE);
    expect(meta.slots.missingWork).toBe(NH_BEFORE);
    expect(meta.class_sentences).toEqual({ closing: CLOSING });
    expect(meta.sentences.find(x => x.step === 'closer')).toMatchObject({ class_line: true, text: CLOSING });
    expect(meta.facts_hash).toBe(CommentBank.factsHash(f));
    expect(meta.facts_hash).toMatch(/^h[0-9a-f]+\.[0-9a-f]+$/);
    expect(meta.approved_at).toBe(APPROVED_AT);
    // The migration's checks: an object, sentences an array, slots and
    // class_sentences objects, facts_hash a string, under 64 KB.
    expect(JSON.stringify(meta).length).toBeLessThan(65536);
  });

  it('nothing is flagged while the facts and the class sentences are as they were', () => {
    const { f, d, rows } = drafted();
    const meta = CommentBank.draftMeta(rows, f);
    expect(CommentBank.staleness(meta, facts(), {}, { text: d.text })).toBeNull();
    expect(CommentBank.staleness(null, f, {})).toBeNull();
    expect(CommentBank.staleness({}, f, {})).toBeNull();
  });

  it('the approved ids for next report leave out edited, class and own sentences', () => {
    const meta = {
      sentences: [
        { id: 'gr01', step: 'grade' },
        { id: 'n36', step: 'example', edited: true },
        { id: 'class:closer', step: 'closer', class_line: true },
        { id: 'text:3', step: null, edited: true },
        { id: 'm01', step: 'notHandedIn' },
      ],
    };
    expect(CommentBank.approvedIds(meta)).toEqual(['gr01', 'm01']);
    expect(CommentBank.approvedIds(null)).toEqual([]);
  });
});

describe('marks changed (CommentBank.staleness)', () => {
  beforeEach(seed);
  it('flags only the sentences whose claimed values changed, with the sentence that is true now', () => {
    const { f, d, rows } = drafted();
    const meta = CommentBank.draftMeta(rows, f);
    markTask4();
    const s = CommentBank.staleness(meta, facts(), {}, { text: d.text });
    expect(s.pieces).toEqual(['Task 4']);
    expect(s.hasGrade).toBe(true);
    const nh = s.changes.find(c => c.before === NH_BEFORE);
    expect(nh).toMatchObject({ kind: 'marks', after: NH_AFTER, id: 'm01' });
    // Every flagged sentence was a bank sentence the record checked; the
    // best piece, the closing and the home sentence still hold.
    const flagged = s.changes.map(c => meta.sentences[c.i].step);
    expect(flagged).toContain('notHandedIn');
    expect(flagged).not.toContain('closer');
    expect(flagged).not.toContain('home');
    expect(flagged).not.toContain('example');
  });

  it('a changed hash with no claimed value changed flags nothing', () => {
    const { f, d, rows } = drafted();
    const meta = CommentBank.draftMeta(rows, f);
    saveTermAttendance(CID, PRI.id, TERM, 2, 1);
    const now = facts();
    expect(CommentBank.factsHash(now)).not.toBe(meta.facts_hash);
    expect(CommentBank.staleness(meta, now, {}, { text: d.text })).toBeNull();
  });

  it('never flags a sentence the teacher edited, or one no longer in the comment', () => {
    const { f, d, own, rows } = drafted();
    const at = rows.findIndex(r => r.step === 'notHandedIn');
    rows[at] = Object.assign({}, rows[at], { text: 'Task 4 and Task 8 are still to come.', edited: true });
    const meta = CommentBank.draftMeta(rows, f);
    expect(meta.sentences[at]).toMatchObject({ edited: true });
    expect(meta.sentences[at].values).toBeUndefined();
    markTask4();
    const s = CommentBank.staleness(meta, facts(), {});
    expect(s.changes.map(c => c.i)).not.toContain(at);
    // The grade sentence is gone from the saved comment: not shown.
    own[at] = { ...own[at], text: rows[at].text, isEdited: true };
    const text = compose(own).text.replace(rows[0].text, '').trim();
    const t = CommentBank.staleness(meta, facts(), {}, { text: text });
    expect(t === null || t.changes.every(c => c.i !== 0)).toBe(true);
    expect(d.text).toContain(NH_BEFORE);
  });

  it('Keep as Approved keeps the sentence for good; the facts become the record’s once none is left', () => {
    const { f, d, rows } = drafted();
    let meta = CommentBank.draftMeta(rows, f);
    markTask4();
    const now = facts();
    let s = CommentBank.staleness(meta, now, {}, { text: d.text });
    const n = s.changes.length;
    s.changes.forEach(c => {
      const left = CommentBank.staleness(meta, now, {}, { text: d.text });
      meta = CommentBank.keepApproved(meta, left.changes[0], left, now);
    });
    expect(meta.sentences.filter(x => x.kept).length).toBe(n);
    expect(meta.facts_hash).toBe(CommentBank.factsHash(now));
    expect(CommentBank.staleness(meta, now, {}, { text: d.text })).toBeNull();
  });
});

describe('a class sentence edited after approval (Decision 1)', () => {
  beforeEach(seed);
  it('flags the closing sentence the comment used, with the new one; Keep as Approved until it changes again', () => {
    const { f, d, rows } = drafted();
    let meta = CommentBank.draftMeta(rows, f);
    saveReportConfig(CID, { commentSettings: { closing: 'Thank you for your hard work this term.' } });
    let s = CommentBank.staleness(meta, facts(), {}, { text: d.text });
    expect(s.changes).toEqual([
      {
        i: meta.sentences.findIndex(x => x.step === 'closer'),
        kind: 'class',
        key: 'closing',
        before: CLOSING,
        after: 'Thank you for your hard work this term.',
      },
    ]);
    expect(s.pieces).toEqual([]);
    meta = CommentBank.keepApproved(meta, s.changes[0], s, facts());
    expect(meta.class_seen).toEqual({ closing: 'Thank you for your hard work this term.' });
    expect(meta.class_sentences).toEqual({ closing: CLOSING });
    expect(CommentBank.staleness(meta, facts(), {}, { text: d.text })).toBeNull();
    saveReportConfig(CID, { commentSettings: { closing: 'See you in January.' } });
    s = CommentBank.staleness(meta, facts(), {}, { text: d.text });
    expect(s.changes[0]).toMatchObject({ before: CLOSING, after: 'See you in January.' });
    // A closing taken away: the sentence that is true now is none.
    saveReportConfig(CID, { commentSettings: { closing: '' } });
    expect(CommentBank.staleness(meta, facts(), {}, { text: d.text }).changes[0].after).toBe('');
  });
});
