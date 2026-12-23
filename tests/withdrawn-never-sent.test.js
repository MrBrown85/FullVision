/**
 * A student withdrawn before they ever reached the server is sent as a withdrawn student, with their marks, when
 * they hold work (the server move, step 5b; shared/withdrawn-never-sent.ts).
 *
 * Before: their entry in the Withdrawn list was the only copy of them and of every mark they had. A class made
 * offline sent nothing for its Withdrawn list, and a class load kept such an entry as it was, for good.
 *
 * No local id reaches the server (rule 6): every enrollment id each call names is checked.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { CID, SEC, UUID, openClass, setOnline, signIn } from './helpers/signed-in-class.js';

// Local ids are made once and never again; a test that reused one would be told the server id the last test gave it.
let ANN;
let BO;
let n = 0;
let s;
beforeEach(async () => {
  n += 1;
  ANN = 'sLOCALANN5b' + n;
  BO = 'sLOCALBO5b' + n;
  s = signIn();
  await openClass(s.fake);
});
afterEach(() => s.signOut());

const person = (id, firstName) => ({ id, firstName, lastName: 'Lee', designations: [] });
const at = name => s.fake.calls.findIndex(c => c.name === name);
const enrollmentsNamed = () => s.fake.calls.map(c => c.params.p_enrollment_id).filter(Boolean);
async function sendAll() {
  for (let i = 0; i < 4; i++) await s.sendAll();
}

describe('a student withdrawn before reaching the server', () => {
  it('in a class made offline: sent with their marks and note, then withdrawn; one with no work is not sent', async () => {
    setOnline(false);
    const local = createCourse({ name: 'Science 8' }).id;
    const quiz = 'aLOCALQUIZ5b' + n;
    saveStudents(local, [person(ANN, 'Ann'), person(BO, 'Bo'), person('sLOCALCY5b' + n, 'Cy')]);
    saveAssessments(local, [
      { id: quiz, title: 'Quiz', type: 'summative', scoreMode: 'points', maxPoints: 10, tagIds: [] },
    ]);
    saveScores(local, { [ANN]: [{ id: 'sc1', assessmentId: quiz, tagId: '', score: 8, type: 'summative' }] });
    saveNotes(local, { [ANN]: 'Reads at lunch' });
    withdrawStudent(local, ANN);
    withdrawStudent(local, BO);
    await settle();

    await sendAll();
    const cid = Object.keys(COURSES).find(id => UUID.test(id) && id !== CID);
    expect(cid).toMatch(UUID);

    // Ann and Cy are created; Bo, who holds nothing, is not.
    expect(
      s
        .callsTo('create_student_and_enroll')
        .map(p => p.p_first_name)
        .sort(),
    ).toEqual(['Ann', 'Cy']);
    const withdrawn = s.callsTo('withdraw_student');
    expect(withdrawn.length).toBe(1);
    const sid = withdrawn[0].p_enrollment_id;
    expect(sid).toMatch(UUID);
    // Her mark and her note name the id the server gave her and follow her own create. The mark also waits for its
    // assessment's create, so it can land after the withdrawal; the server takes a mark for a withdrawn student.
    const mark = s.fake.calls.findIndex(c => /score/.test(c.name) && c.params.p_enrollment_id === sid);
    const note = s.fake.calls.findIndex(c => /note/.test(c.name) && c.params.p_enrollment_id === sid);
    expect(mark).toBeGreaterThan(at('create_student_and_enroll'));
    expect(note).toBeGreaterThan(at('create_student_and_enroll'));
    expect(at('withdraw_student')).toBeGreaterThan(at('create_student_and_enroll'));
    expect(Number(s.fake.calls[mark].params.p_value ?? s.fake.calls[mark].params.p_score)).toBe(8);
    enrollmentsNamed().forEach(id => expect(id).toMatch(UUID));
    // Nothing is left waiting, so a refresh of the class can finish.
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });

    // On this device she is off the roster and in the Withdrawn list, with her records, under the server's id.
    expect(getStudents(cid).map(st => st.firstName)).toEqual(['Cy']);
    const list = getWithdrawnStudents(cid);
    expect(list.map(w => w.student.id).sort()).toEqual([sid, BO].sort());
    const hers = list.find(w => w.student.id === sid).records;
    expect(hers.scores.map(e => e.score)).toEqual([8]);
    expect(hers.notes).toBe('Reads at lunch');
    expect(getScores(cid)[sid]).toBeUndefined();
  });

  it('in a class the server has: sent at the next class load, once', async () => {
    const quiz = getAssessments(CID)[0];
    const entry = (id, firstName, records) => ({
      student: person(id, firstName),
      withdrawnAt: '2026-12-01T00:00:00.000Z',
      index: 0,
      records,
    });
    _saveWithdrawn(CID, [
      entry(ANN, 'Ann', {
        scores: [{ id: 'sc1', assessmentId: quiz.id, tagId: quiz.tagIds[0], score: 3, type: 'summative' }],
        overrides: { [SEC]: { level: 4, reason: 'Seen in class', date: '2026-12-01', calculated: 3 } },
        observations: [{ id: 'qo_5b' + n, text: 'Led the lab', dims: [], created: '2026-12-01T17:00:00.000Z' }],
      }),
      entry(BO, 'Bo', {}),
    ]);
    const roster = getStudents(CID).map(st => st.id);

    await initData(CID);
    await settle();
    await sendAll();
    await initData(CID);
    await settle();
    await sendAll();

    expect(s.callsTo('create_student_and_enroll').map(p => p.p_first_name)).toEqual(['Ann']);
    expect(s.callsTo('withdraw_student').length).toBe(1);
    const sid = s.callsTo('withdraw_student')[0].p_enrollment_id;
    expect(sid).toMatch(UUID);
    const marks = s.fake.calls.filter(c => /score/.test(c.name) && c.params.p_enrollment_id === sid);
    expect(marks.length).toBe(1);
    expect(s.callsTo('upsert_section_override')).toEqual([
      { p_enrollment_id: sid, p_section_id: SEC, p_level: 4, p_reason: 'Seen in class' },
    ]);
    expect(s.callsTo('create_observation').map(p => [p.p_enrollment_ids, p.p_body])).toEqual([[[sid], 'Led the lab']]);
    expect(s.fake.calls.indexOf(marks[0])).toBeGreaterThan(at('create_student_and_enroll'));
    expect(at('withdraw_student')).toBeGreaterThan(s.fake.calls.indexOf(marks[0]));
    enrollmentsNamed().forEach(id => expect(id).toMatch(UUID));
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
    expect(getStudents(CID).map(st => st.id)).toEqual(roster);
    expect(
      getWithdrawnStudents(CID)
        .map(w => w.student.id)
        .sort(),
    ).toEqual([sid, BO].sort());
  });

  it('when the outbox refuses the create: back in the Withdrawn list as before, nothing sent or left waiting', async () => {
    const quiz = getAssessments(CID)[0];
    const was = {
      student: person(ANN, 'Ann'),
      withdrawnAt: '2026-12-01T00:00:00.000Z',
      index: 0,
      records: { scores: [{ id: 'sc1', assessmentId: quiz.id, tagId: quiz.tagIds[0], score: 3, type: 'summative' }] },
    };
    _saveWithdrawn(CID, [structuredClone(was)]);
    const roster = getStudents(CID).map(st => st.id);
    const push = window.v2Queue.push;
    window.v2Queue.push = function (name) {
      if (name !== 'create_student_and_enroll') return push.apply(this, arguments);
      return Object.assign(Promise.resolve({ data: null, error: { message: 'full', refused: 'full' } }), {
        refused: 'full',
      });
    };
    try {
      await initData(CID);
      await settle();
    } finally {
      window.v2Queue.push = push;
    }
    await sendAll();

    expect(getStudents(CID).map(st => st.id)).toEqual(roster);
    expect(getWithdrawnStudents(CID)).toEqual([was]);
    expect(getScores(CID)[ANN]).toBeUndefined();
    expect(s.fake.calls.filter(c => c.params.p_enrollment_id === ANN || c.name === 'withdraw_student')).toEqual([]);
    expect(s.callsTo('create_student_and_enroll')).toEqual([]);
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });

    // The next class load, with the outbox taking writes again, sends her.
    await initData(CID);
    await settle();
    await sendAll();
    expect(s.callsTo('create_student_and_enroll').map(p => p.p_first_name)).toEqual(['Ann']);
    expect(s.callsTo('withdraw_student').length).toBe(1);
  });
});
