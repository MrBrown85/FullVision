/** Tests of the old computer app (teacher/), from tests/comment-bank-retired-wording.test.js. They go with it. */
import './setup.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const retiredById = id => COMMENT_BANK.retired.find(s => s.id === id);

/* A saved comment that holds a retired sentence. */
describe('a saved comment that holds a retired sentence', () => {
  const RQ = ReportQuestionnaire;
  const CID = 'course-retired-wording';
  const TERM = 'term-1';
  const PRI = { id: 'stu-pri', firstName: 'Priya', lastName: 'Nandi', pronouns: 'she/her' };
  const secs = ['Evidence', 'Perspective', 'Significance'];
  const OLD_NH = 'This term, two assignments are not handed in: “Task 4” and “Task 8.”';
  const OLD_ATT = 'This term, she has been absent for three classes.';
  let hadDoc, oldDoc;

  beforeAll(() => {
    hadDoc = 'document' in globalThis;
    oldDoc = globalThis.document;
    globalThis.document = {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      body: { classList: { add() {}, remove() {} } },
    };
  });
  afterAll(() => {
    if (hadDoc) globalThis.document = oldDoc;
    else delete globalThis.document;
    delete COURSES[CID];
  });
  beforeEach(() => {
    COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
    _cache.students[CID] = [Object.assign({}, PRI)];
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
    const missing = ['a3', 'a7'];
    _cache.scores[CID] = {
      [PRI.id]: _cache.assessments[CID].filter(a => missing.indexOf(a.id) < 0).map(a => ({
        assessmentId: a.id,
        tagId: a.tagIds[0],
        score: 3,
        date: a.date,
      })),
    };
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
    clearProfCache();
  });

  const facts1 = () => CommentBank.facts(CID, PRI, TERM);

  /* Priya's draft with its Not Handed In sentence put back as the old m11
     read, and an attendance sentence as the old h62 read, each with its
     record (values) as the approval kept it. */
  function savedWithRetired() {
    const f = facts1();
    // The year's total is 10; this term's share, which the old sentence said, is 3.
    f.absent = 10;
    f.absentTerm = 3;
    const ctx = CommentBank.context(f, {});
    let seed = 5;
    while (!CommentBank.draft(ctx, { seed }).ids.includes('m01')) seed++;
    const d = CommentBank.draft(ctx, { seed });
    const rows = RQ.rowsFromDraft(d);
    const at = rows.findIndex(r => r.step === 'notHandedIn');
    const old = retiredById('m11');
    const pv = CommentBank.provenanceAs(old, ctx, { missingTitles: '“Task 4” and “Task 8”' });
    rows[at] = Object.assign({}, rows[at], {
      id: 'm11',
      text: OLD_NH,
      drafted: OLD_NH,
      raw: { id: 'm11', part: 'habits', step: 'notHandedIn', text: OLD_NH },
      prov: pv,
      s: old,
    });
    // An attendance sentence the draft did not have, after the Not Handed In one.
    const oldAtt = retiredById('h62');
    const apv = CommentBank.provenanceAs(oldAtt, ctx, { absentClasses: 'three classes' });
    rows.splice(at + 1, 0, {
      id: 'h62',
      step: 'attendance',
      text: OLD_ATT,
      drafted: OLD_ATT,
      edited: false,
      raw: { id: 'h62', part: 'habits', step: 'attendance', text: OLD_ATT },
      prov: apv,
      s: oldAtt,
      classLine: false,
    });
    const text = RQ.composeRows(rows);
    const meta = CommentBank.draftMeta(rows, f, { approvedAt: '2026-10-28T18:00:00.000Z' });
    return { f, ctx, text, meta, rows };
  }

  it('opens with the same text and the same rows: a bank row, never the teacher’s own sentence', () => {
    const { ctx, text, meta } = savedWithRetired();
    const rows = RQ.recoverRows(text, ctx, Object.assign({ teacher_text: [] }, meta));
    const nhRow = rows.find(r => r.text === OLD_NH);
    const attRow = rows.find(r => r.text === OLD_ATT);
    [nhRow, attRow].forEach(r => {
      expect(r, 'row lost').toBeTruthy();
      expect(r.edited).toBe(false);
      expect(RQ.isTyped(r)).toBe(false);
      expect(r.earlier).toBeFalsy();
      expect(RQ.rowLabel(r, '')).not.toBe('Your Sentence');
    });
    expect(nhRow).toMatchObject({ id: 'm11', step: 'notHandedIn' });
    expect(attRow).toMatchObject({ id: 'h62', step: 'attendance' });
    expect(RQ.composeRows(rows)).toBe(text);
    // Saved again, the record still holds both with their values.
    const again = CommentBank.draftMeta(rows, facts1(), {});
    expect(again.sentences.find(s => s.id === 'm11').values.missingTitles).toBe('“Task 4” and “Task 8”');
  });
});
