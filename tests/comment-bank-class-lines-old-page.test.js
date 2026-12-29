/** Tests of the old computer app (teacher/), from tests/comment-bank-class-lines.test.js. They go with it. */
import './setup.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('the class settings (report_config) and the review screen', () => {
  const RQ = ReportQuestionnaire;
  const CID = 'course-lines';
  const TERM = 'term-1';
  const GAB = { id: 'stu-gab', firstName: 'Gabriel', lastName: 'Wong', pronouns: 'he/him' };
  const AVA = { id: 'stu-ava', firstName: 'Ava', lastName: 'Martin', pronouns: 'she/her' };
  let hadDoc, oldDoc, btn, inputs;
  const secs = ['Evidence', 'Perspective', 'Significance'];

  function seed(missing) {
    COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
    _cache.students[CID] = [Object.assign({}, GAB), Object.assign({}, AVA)];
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
    const levels = [4, 3, 2];
    const rows = sid =>
      _cache.assessments[CID].filter(a => !(sid === GAB.id && (missing || []).indexOf(a.id) >= 0)).map(a => ({
        assessmentId: a.id,
        tagId: a.tagIds[0],
        score: levels[Number(a.tagIds[0].slice(1))],
        date: a.date,
      }));
    _cache.scores[CID] = { [GAB.id]: rows(GAB.id), [AVA.id]: rows(AVA.id) };
    const st = {};
    (missing || []).forEach(aid => (st[GAB.id + ':' + aid] = 'NS'));
    _cache.statuses[CID] = st;
    _cache.overrides[CID] = {};
    _cache.courseConfigs[CID] = {};
    _cache.observations[CID] = {};
    _cache.reflections[CID] = {};
    _cache.termRatings[CID] = {};
    _cache.reportConfig[CID] = null;
    localStorage.removeItem('gb-report-config-' + CID);
    clearProfCache();
  }
  function open(sid) {
    RQ.configure({ activeCourse: CID, renderReports: () => {} });
    RQ.tqStudentIndex = RQ.getTqStudents().findIndex(s => s.id === (sid || GAB.id));
    return RQ.renderTermQuestionnaire(CID);
  }
  const settings = () => (getReportConfig(CID) || {}).commentSettings || {};

  beforeAll(() => {
    hadDoc = 'document' in globalThis;
    oldDoc = globalThis.document;
    btn = { disabled: false, title: '' };
    inputs = {};
    globalThis.document = {
      getElementById: id => (id === 'tq-approve-next' ? btn : inputs[id] || null),
      querySelector: () => null,
      querySelectorAll: () => [],
    };
  });
  afterAll(() => {
    if (hadDoc) globalThis.document = oldDoc;
    else delete globalThis.document;
    delete COURSES[CID];
  });

  it('shows the empty states when the class has nothing set', () => {
    seed();
    const html = open();
    expect(html).toContain('>+ Support Line ▾</button>');
    expect(html).not.toContain('No support lines chosen');
    expect(html).toContain('>+ Closing Sentence for the Class</button>');
    expect(html).not.toContain('No closing sentence for this class');
    expect(html).not.toContain('limit');
    expect(html).not.toContain('qn-required');
  });

  it('shows the Not Handed In row with the late-work line for a student with missing work', () => {
    seed(['a9', 'a8']);
    COURSES[CID].lateWorkPolicy = 'Late work is accepted until December 4.';
    const html = open();
    expect(html).toContain('aria-label="Missing Work"');
    expect(html).toContain('Late work is accepted until December 4.');
    expect(html).toContain('2 of 10');
    expect(open(AVA.id)).not.toContain('Not Handed In');
  });

  it('shows the Not Handed In sentence the comment has, and before Generate the one it will write (Step 4 group 2 #52)', () => {
    seed(['a9', 'a8']);
    const st = getStudents(CID).find(s => s.id === GAB.id);
    const f = CommentBank.facts(CID, st, TERM);
    const fixed = CommentBank.notHandedInSentence(f.notHandedIn);
    // Every frame of the step, until one words the fact differently.
    let d;
    for (let seedN = 1; seedN < 60; seedN++) {
      d = CommentBank.draft(CommentBank.context(f, {}), { seed: seedN, quiet: true });
      const x = d.sentences.find(y => y.step === 'notHandedIn');
      if (x && x.text !== fixed) break;
    }
    const said = d.sentences.find(y => y.step === 'notHandedIn').text;
    expect(said).not.toBe(fixed);
    upsertTermRating(CID, GAB.id, TERM, { narrative: d.text });
    const html = open();
    const box = html.slice(html.indexOf('aria-label="Missing Work"'));
    expect(box.slice(0, box.indexOf('</section>'))).toContain(said);
  });

  it('leaves Completes Work blank until the teacher rates it; clearing returns it to blank (Step 4 group 3 #65, Nov 4)', () => {
    seed(['a9', 'a8']);
    const st = getStudents(CID).find(s => s.id === GAB.id);
    // The record has work in it, but nothing is rated from it.
    expect(CommentBank.facts(CID, st, TERM).record.total).toBeGreaterThan(0);
    expect(CommentBank.effectiveHabits({}, CommentBank.facts(CID, st, TERM).record)).toEqual({});
    const blank =
      /class="qn-hs" role="slider" tabindex="0" data-habit="completes" data-value="0"[^>]*aria-valuemax="4" aria-valuetext="Not rated"/;
    let html = open();
    expect(html).toMatch(blank);
    expect(html).not.toContain('from-record');
    expect(html).not.toContain('from the assignment record');
    expect(html).not.toContain('From assignments:');
    expect(html).toContain('0 of 6 Rated');
    // Rated by the teacher: the slider shows their rating.
    upsertTermRating(CID, GAB.id, TERM, { habits: { completes: 4 } });
    html = open();
    expect(html).toMatch(
      /class="qn-hs set" role="slider" tabindex="0" data-habit="completes" data-value="4"[^>]*aria-valuenow="4" aria-valuetext="Consistently"/,
    );
    expect(html).toContain('1 of 6 Rated');
    // Cleared: blank again, not the record's guess.
    upsertTermRating(CID, GAB.id, TERM, { habits: {} });
    html = open();
    expect(html).toMatch(blank);
    expect(html).toContain('0 of 6 Rated');
  });

  it('saves the closing sentence for the class; approved comments keep the old one', () => {
    seed();
    saveReportConfig(CID, { commentSettings: { closing: 'Extra help is at lunch on Tuesdays in [Room].' } });
    upsertTermRating(CID, GAB.id, TERM, {
      narrative: 'Gabriel is earning a B. Extra help is at lunch on Tuesdays in [Room].',
    });
    upsertTermRating(CID, AVA.id, TERM, {
      narrative: 'Ava is earning an A. Extra help is at lunch on Tuesdays in [Room].',
      approvedAt: '2026-10-30T10:00:00Z',
    });
    open();
    RQ.tqLine('editClosing');
    expect(RQ.renderTermQuestionnaire(CID)).toContain('aria-label="Closing sentence for History 12"');
    inputs['tq-line-closing'] = { value: 'Extra help is at lunch on Wednesdays.', focus() {} };
    RQ.tqLine('saveClosing');
    expect(settings().closing).toBe('Extra help is at lunch on Wednesdays.');
    expect(getStudentTermRating(CID, GAB.id, TERM).narrative).toBe(
      'Gabriel is earning a B. Extra help is at lunch on Wednesdays.',
    );
    expect(getStudentTermRating(CID, AVA.id, TERM).narrative).toBe(
      'Ava is earning an A. Extra help is at lunch on Tuesdays in [Room].',
    );
    expect(getStudentTermRating(CID, AVA.id, TERM).approvedAt).toBe('2026-10-30T10:00:00Z');
    // Emptied: the sentence comes out of the comment not yet approved.
    RQ.tqLine('editClosing');
    inputs['tq-line-closing'] = { value: '', focus() {} };
    RQ.tqLine('saveClosing');
    expect(getStudentTermRating(CID, GAB.id, TERM).narrative).toBe('Gabriel is earning a B.');
    delete inputs['tq-line-closing'];
  });

  it('saves the late-work line as the class’s Late Work Policy', () => {
    seed(['a9']);
    open();
    RQ.tqLine('editLate');
    const html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('aria-label="Late work line for History 12"');
    inputs['tq-line-late'] = { value: 'Late work is accepted until December 4.', focus() {} };
    RQ.tqLine('saveLate');
    expect(COURSES[CID].lateWorkPolicy).toBe('Late work is accepted until December 4.');
    delete inputs['tq-line-late'];
  });

  it('ticks lines, writes one, and picks or leaves out a line for one student', () => {
    seed();
    open();
    RQ.tqLineChange({ dataset: { tqSupport: 'sl-sources' }, checked: true });
    expect(settings().supportChosen).toEqual(['sl-sources']);
    RQ.tqLine('supportMenu');
    let html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('role="menu" aria-label="Support lines for History 12"');
    expect(html).toContain('Use for Gabriel');
    expect(html).toContain('Lines you will do in History 12');
    expect(html).toContain('In use · fits Significance');
    expect(html).toContain('Leave this sentence out');
    expect(html).toContain('For Gabriel only');
    expect(html).toContain('+ Write Your Own');
    RQ.tqLine('writeOwn');
    inputs['tq-line-own'] = { value: 'In class, I will meet with the group each Friday.', focus() {} };
    RQ.tqLine('saveOwn');
    delete inputs['tq-line-own'];
    const own = settings().supportOwn[0];
    expect(own.text).toBe('In class, I will meet with the group each Friday.');
    expect(settings().supportChosen).toEqual(['sl-sources', own.id]);
    RQ.tqLine('pickSupport', { dataset: { line: own.id } });
    expect(settings().supportFor[TERM][GAB.id]).toBe(own.id);
    html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('In class, I will meet with the group each Friday.');
    RQ.tqLine('pickSupport', { dataset: { line: 'none' } });
    html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('Left out of this comment.');
    // Ava still gets the class's line.
    const f = CommentBank.facts(
      CID,
      getStudents(CID).find(s => s.id === AVA.id),
      TERM,
    );
    expect(CommentBank.context(f, {}).supportLine).toBe('In class, I will give feedback on source work each week.');
  });

  it('puts a support line picked or ticked into a comment that had none, the rest as it was (Step 4 group 2 #51)', () => {
    seed();
    upsertTermRating(CID, GAB.id, TERM, { narrative: 'Gabriel is earning a B. Thank you for a good term.' });
    open();
    RQ.tqLineChange({ dataset: { tqSupport: 'sl-sources' }, checked: true });
    expect(getStudentTermRating(CID, GAB.id, TERM).narrative).toBe(
      'Gabriel is earning a B. Thank you for a good term. In class, I will give feedback on source work each week.',
    );
    // Swapped for another line in place, not added twice.
    RQ.tqLine('writeOwn');
    inputs['tq-line-own'] = { value: 'In class, I will meet with the group each Friday.', focus() {} };
    RQ.tqLine('saveOwn');
    delete inputs['tq-line-own'];
    RQ.tqLine('pickSupport', { dataset: { line: settings().supportOwn[0].id } });
    expect(getStudentTermRating(CID, GAB.id, TERM).narrative).toBe(
      'Gabriel is earning a B. Thank you for a good term. In class, I will meet with the group each Friday.',
    );
    // An approved comment is never rewritten.
    RQ.tqLine('pickSupport', { dataset: { line: 'none' } });
    upsertTermRating(CID, GAB.id, TERM, { narrative: 'Gabriel is earning a B.', approvedAt: '2026-10-30T10:00:00Z' });
    RQ.tqLine('pickSupport', { dataset: { line: 'sl-sources' } });
    expect(getStudentTermRating(CID, GAB.id, TERM).narrative).toBe('Gabriel is earning a B.');
  });

  it('says why the Support row is empty when no ticked line fits, not that it was left out', () => {
    seed();
    // A line of the teacher's own fits no skill: ticked, it is picked only by hand.
    saveReportConfig(CID, {
      commentSettings: {
        supportOwn: [{ id: 'own-1', text: 'In class, I will meet with the group each Friday.' }],
        supportChosen: ['own-1'],
      },
    });
    const html = open();
    expect(html).toContain('None of the ticked lines fits Gabriel, so the comment leaves this sentence out.');
    expect(html).not.toContain('Left out of this comment.');
  });

  it('has no character limit: a saved one is not read, the count is only the count, Approve stays on', () => {
    seed();
    saveReportConfig(CID, { form: { sides: [] }, commentSettings: { charLimit: 100 } });
    upsertTermRating(CID, GAB.id, TERM, { narrative: 'x'.repeat(1200) });
    const html = open();
    expect(html).toContain('<span class="qn-count-text" id="tq-count">1,200 characters</span>');
    expect(html).not.toContain('Character limit');
    expect(html).not.toContain('class="qn-count over"');
    const st = RQ.getTqStudents()[RQ.tqStudentIndex];
    expect(RQ.approveBlockers(st)).toEqual([]);
  });
});
