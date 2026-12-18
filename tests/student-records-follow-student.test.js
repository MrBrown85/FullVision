/**
 * A student's goals, reflections, self-assessments, hand-set levels and term ratings follow the student to the server (the server
 * move, step 1, item C).
 *
 * Before: each was sent only when the student already had a server id, so one typed for a student added offline
 * stayed on this device. Now each is queued behind the student's own save (and a goal or reflection behind its
 * section's), and is re-keyed to the server's id when that save lands. The same for a class made on this device:
 * when the class's own create lands, what was typed in it is sent, once.
 *
 * No local id reaches the server (rule 6): every id each call names is checked.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { CID, SEC, UUID, openClass, setOnline, signIn, stored } from './helpers/signed-in-class.js';

// Local ids are made once and never again; a test that reused one would be told the server id the last test gave it.
let STU;
let STD; // a standard added offline: its section and its tag share this id (the flat map)
let n = 0;
const SENDS = ['upsert_goal', 'upsert_reflection', 'upsert_core_self_assessment', 'save_term_rating'];

let s;
beforeEach(async () => {
  n += 1;
  STU = 'sLOCALANN' + n;
  STD = 'stdLOCAL' + n;
  s = signIn();
  await openClass(s.fake);
});
afterEach(() => s.signOut());

const entry = name => stored(name)[0];
const addStudent = cid =>
  saveStudents(cid, getStudents(cid).concat([{ id: STU, firstName: 'Ann', lastName: 'Lee', designations: [] }]));
function addStandard(cid) {
  const map = structuredClone(getLearningMap(cid));
  const subject = map.subjects[0].id;
  map.sections.push({
    id: STD,
    subject,
    name: 'Questioning',
    shortName: 'Questioning',
    tags: [{ id: STD, label: 'Ask', subject, name: 'Ask', shortName: 'Ask' }],
  });
  saveLearningMap(cid, map);
}
/* What the student page and the report do when a teacher types each one. */
function typeRecords(cid, section) {
  saveGoals(cid, { [STU]: { [section]: 'Read every day' } });
  setGoalDate(cid, STU, section, '2026-12-16T17:00:00.000Z');
  window.v2.saveGoal(STU, section, 'Read every day');
  saveReflections(cid, { [STU]: { [section]: { text: 'I read more this term', confidence: 3 } } });
  window.v2.saveReflection(STU, section, 'I read more this term', 3);
  saveCoreSelfAssessment(cid, STU, 'T1', 'CT', { level: 3, text: 'I can explain my thinking' });
  upsertTermRating(cid, STU, 'term-1', { narrative: '<p>Ann had a strong term.</p>' });
}
const idOf = (name, at) => s.fake.calls.findIndex(c => c.name === name && (!at || at(c.params)));
/* Every id a call names, top level and one level down. */
function idsSent() {
  const out = [];
  s.fake.calls.forEach(c =>
    JSON.stringify(c.params, (k, v) => {
      if (typeof v === 'string' && /(^|_)ids?$/.test(k) && k !== 'p_core_id') out.push(c.name + ' ' + k + ' ' + v);
      return v;
    }),
  );
  return out;
}

describe('a student added offline', () => {
  it('each record waits on the student, and names the server’s id when the student lands', async () => {
    setOnline(false);
    addStudent(CID);
    await settle();
    typeRecords(CID, SEC);
    await settle();

    SENDS.forEach(name => expect(entry(name).blocked_on, name).toEqual([STU]));
    expect(entry('upsert_goal').payload.p_enrollment_id).toBe(STU);

    await s.sendAll();
    await s.sendAll();
    const enrolled = s.fake.calls.find(c => c.name === 'create_student_and_enroll');
    expect(enrolled).toBeTruthy();
    const sid = getStudents(CID).find(st => st.firstName === 'Ann').id;
    expect(sid).toMatch(UUID);
    SENDS.forEach(name => {
      const sent = s.callsTo(name);
      expect(sent.length, name).toBe(1);
      expect(sent[0].p_enrollment_id, name).toBe(sid);
      // In order after the student's own create.
      expect(idOf(name), name).toBeGreaterThan(idOf('create_student_and_enroll'));
    });
    idsSent().forEach(line => expect(line).toMatch(/ [0-9a-f-]{36}$/));
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });

    // The self-assessments and the goal dates are under the server's id, in memory and in the saved copy.
    expect(Object.keys(getCoreSelf(CID))).toEqual([sid]);
    expect(getCoreSelf(CID)[sid].T1.CT.level).toBe(3);
    expect(Object.keys(getGoalDates(CID))).toEqual([sid]);
    expect(Object.keys(JSON.parse(localStorage.getItem('gb-core-self-' + CID)))).toEqual([sid]);
    expect(Object.keys(JSON.parse(localStorage.getItem('gb-goal-dates-' + CID)))).toEqual([sid]);
  });

  it('a goal on a standard added offline waits on both, and names both server ids', async () => {
    setOnline(false);
    addStudent(CID);
    addStandard(CID);
    await settle();
    typeRecords(CID, STD);
    await settle();
    expect(entry('upsert_goal').blocked_on.slice().sort()).toEqual([STU, STD].sort());
    expect(entry('upsert_reflection').blocked_on.slice().sort()).toEqual([STU, STD].sort());

    await s.sendAll();
    await s.sendAll();
    const sid = getStudents(CID).find(st => st.firstName === 'Ann').id;
    const section = s.callsTo('upsert_goal')[0].p_section_id;
    expect(s.callsTo('upsert_goal')[0].p_enrollment_id).toBe(sid);
    expect(section).toMatch(UUID);
    expect(s.callsTo('upsert_reflection')[0].p_section_id).toBe(section);
    expect(idOf('upsert_goal')).toBeGreaterThan(idOf('upsert_section'));
    idsSent().forEach(line => expect(line).toMatch(/ [0-9a-f-]{36}$/));
    // The goal's date follows the section too.
    expect(getGoalDates(CID)[sid]).toEqual({ [section]: '2026-12-16T17:00:00.000Z' });
  });

  it('a level set by hand waits on the student, and is kept once the server knows them', async () => {
    setOnline(false);
    addStudent(CID);
    await settle();
    setSectionOverride(CID, STU, SEC, 3, 'Seen in class');
    await settle();
    expect(entry('upsert_section_override').blocked_on).toEqual([STU]);

    await s.sendAll();
    await s.sendAll();
    const sid = getStudents(CID).find(st => st.firstName === 'Ann').id;
    expect(s.callsTo('upsert_section_override')).toEqual([
      { p_enrollment_id: sid, p_section_id: SEC, p_level: 3, p_reason: 'Seen in class' },
    ]);
    expect(idOf('upsert_section_override')).toBeGreaterThan(idOf('create_student_and_enroll'));
    expect(getSectionOverride(CID, sid, SEC)).toMatchObject({ level: 3, reason: 'Seen in class' });
  });

  it('a level set, cleared and set again before the student is saved ends as it was last set', async () => {
    setOnline(false);
    addStudent(CID);
    await settle();
    setSectionOverride(CID, STU, SEC, 3, 'Seen in class');
    setSectionOverride(CID, STU, SEC, 0, '');
    setSectionOverride(CID, STU, SEC, 4, 'Seen again');
    await settle();
    await s.sendAll();
    await s.sendAll();
    const sent = s.fake.calls.filter(c => /section_override$/.test(c.name));
    expect(sent[sent.length - 1]).toMatchObject({ name: 'upsert_section_override', params: { p_level: 4 } });
  });

  it('for a student or a section nothing is waiting to save, nothing is sent', async () => {
    saveCoreSelfAssessment(CID, 'sNOBODY', 'T1', 'CT', { level: 2 });
    window.v2.saveGoal('sNOBODY', SEC, 'A goal');
    window.v2.saveReflection(getStudents(CID)[0].id, 'secNOWHERE', 'A reflection', 3);
    setSectionOverride(CID, 'sNOBODY', SEC, 3, 'Seen in class');
    setSectionOverride(CID, 'sNOBODY', SEC, 0, '');
    await settle();
    await s.sendAll();
    expect(window.v2Queue.stats().queued).toBe(0);
    expect(SENDS.map(name => s.callsTo(name).length)).toEqual([0, 0, 0, 0]);
    // It is kept on this device as before.
    expect(getCoreSelf(CID).sNOBODY.T1.CT.level).toBe(2);
  });
});

describe('a class made on this device, while its own create waits', () => {
  it('when the class lands, each record typed in it is sent once, behind its student and its section', async () => {
    setOnline(false);
    const course = createCourse({ name: 'Science 8' });
    const local = course.id;
    saveStudents(local, [{ id: STU, firstName: 'Ann', lastName: 'Lee', designations: [] }]);
    saveLearningMap(local, {
      subjects: [{ id: 'subLOCAL1', name: 'Science', color: '#6366f1' }],
      sections: [
        {
          id: STD,
          subject: 'subLOCAL1',
          name: 'Questioning',
          shortName: 'Questioning',
          tags: [{ id: STD, label: 'Ask', subject: 'subLOCAL1', name: 'Ask', shortName: 'Ask' }],
        },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    });
    typeRecords(local, STD);
    toggleFlag(local, STU);
    setSectionOverride(local, STU, STD, 3, 'Seen in class');
    addQuickOb(local, STU, 'Helped a classmate', ['collaboration'], 'strength', null);
    addObservationFollowUp(local, getQuickObs(local)[STU][0].id, 'called_home', 'Spoke to Mom');
    upsertTermRating(local, STU, 'term-1', { absences: 2, lates: 1 });
    saveReportConfig(local, { header: { enabled: true }, _preset: 'brief' });
    await settle();
    // Nothing of the class's can be sent yet: only its own create waits.
    expect(SENDS.map(name => window.v2Queue.queued(name).length)).toEqual([0, 0, 0, 0]);

    await s.sendAll();
    await s.sendAll();
    await s.sendAll();
    const cid = s.callsTo('create_course').length && Object.keys(COURSES).find(id => UUID.test(id) && id !== CID);
    expect(cid).toMatch(UUID);
    const sid = getStudents(cid)[0].id;
    expect(sid).toMatch(UUID);
    SENDS.concat(['save_term_attendance', 'save_report_config']).forEach(name =>
      expect(s.callsTo(name).length, name).toBe(1),
    );
    SENDS.concat(['save_term_attendance']).forEach(name => expect(s.callsTo(name)[0].p_enrollment_id, name).toBe(sid));
    expect(s.callsTo('update_enrollment').filter(p => p.p_patch && p.p_patch.is_flagged === true)).toEqual([
      expect.objectContaining({ p_id: sid }),
    ]);
    expect(s.callsTo('save_report_config')[0]).toMatchObject({
      p_course_id: cid,
      p_blocks_config: { header: { enabled: true } },
      p_preset: 'brief',
    });
    expect(s.callsTo('upsert_goal')[0].p_section_id).toMatch(UUID);
    expect(s.callsTo('upsert_section_override')).toEqual([
      {
        p_enrollment_id: sid,
        p_section_id: s.callsTo('upsert_goal')[0].p_section_id,
        p_level: 3,
        p_reason: 'Seen in class',
      },
    ]);
    expect(Object.keys(getOverrides(cid))).toEqual([sid]);
    const [seen] = getQuickObs(cid)[sid];
    expect(s.callsTo('create_observation')).toEqual([
      expect.objectContaining({
        p_course_id: cid,
        p_enrollment_ids: [sid],
        p_body: 'Helped a classmate',
      }),
    ]);
    expect(s.callsTo('create_observation_follow_up')).toEqual([
      expect.objectContaining({ p_follow_up_of: seen.id, p_body: 'Spoke to Mom', p_kind: 'called_home' }),
    ]);
    expect(seen.id).toMatch(UUID);
    expect(seen.followUps[0].id).toMatch(UUID);
    expect(s.callsTo('save_term_rating')[0].p_payload.narrative_html).toBe('<p>Ann had a strong term.</p>');
    expect(s.callsTo('save_term_attendance')[0]).toMatchObject({ p_absences: 2, p_lates: 1 });
    idsSent().forEach(line => expect(line).toMatch(/ [0-9a-f-]{36}$/));
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
    // The self-assessments and goal dates crossed with the class, under the server's ids.
    expect(getCoreSelf(cid)[sid].T1.CT.level).toBe(3);
    expect(Object.keys(getGoalDates(cid))).toEqual([sid]);
  });
});
