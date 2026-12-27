/**
 * What typing one mark in the new Gradebook saves: the rows queued for the server and their order, the copy on this
 * device, who hears of it, what an undo puts back, and what a full disk leaves.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { packDoorForMac } from '../scripts/build-door-pack.mjs';
import { readAssessments } from '../data-api/assessments.ts';
import { readStudents } from '../data-api/students.ts';
import { clearScore, typeLevel, typeRowLevel, typeStatus } from '../data-api/typed.ts';
import { undoLast } from '../data-api/undo.ts';
import { hearData } from '../shared/data-heard.ts';
import { syntheticClass } from './eval-fixture.js';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { clearClass, seedClass, signIn, U } from './helpers/pin-save-paths.js';
import { runPack, serverWith } from './helpers/teacher-pack.js';

const KEY = /^s\d{13}[a-z0-9]+$/; // the queue's own; these saves carry no p_idempotency_key

/** localStorage that counts what is written, and is full for a text `noRoom` turns away. */
class Disk extends Map {
  writes = [];
  noRoom = () => false;
  set(key, text) {
    if (/^gb-scores-/.test(key)) {
      if (this.noRoom(text)) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      this.writes?.push(text); // not there yet while Map makes itself
    }
    return super.set(key, text);
  }
}

describe('a signed-in teacher, offline so the queue can be read', () => {
  let bundle, door, disk, cid, sid, two, points, group, tags;

  beforeEach(async () => {
    bundle = syntheticClass();
    [two, points, , , group] = bundle.gradebook.assessments;
    Object.assign(points, { score_mode: 'points', max_points: 10 });
    const ids = bundle.gradebook.students.map(s => s.enrollment_id);
    sid = ids[0];
    tags = two.tag_ids;
    Object.assign(group, { collab_mode: 'group', collab_config: { groups: [ids.slice(0, 3)] } });
    // The group's marks are one mark: members with different ones are graded apart.
    for (const name of ['score_rows', 'tag_rows'])
      bundle.gradebook[name].filter(r => r[0] < 3 && r[1] === 4).forEach(r => (r[name === 'tag_rows' ? 3 : 2] = 3));
    const host = serverWith(bundle);
    disk = new Disk();
    const { ctx } = await runPack({ pack: packDoorForMac, host, storage: disk });
    ctx.FullVisionTeacher.setOnline(true);
    door = ctx.FullVisionDoor;
    cid = await door.openFullVision();
    host.online = false;
    ctx.FullVisionTeacher.setOnline(false);
    disk.writes = [];
  }, 60000);

  const type = (piece, level) => ({
    ...door.typeLevel({ classId: cid, studentId: sid, assessmentId: piece.id }, level),
  });
  const queued = () =>
    JSON.parse(disk.get('fv-sync-queue-v1')).entries.filter(e => e.endpoint !== 'note_course_opened');
  const row = (tagId, level, studentId = sid, piece = two) => [
    'upsert_tag_score',
    {
      p_enrollment_id: studentId,
      p_assessment_id: piece.id,
      p_tag_id: tagId,
      p_value: level,
      p_modifier: 0,
      p_comment: null,
    },
  ];
  const rows = () => queued().map(({ endpoint, payload }) => [endpoint, payload]);
  /** Student → each competency's level, on one piece. */
  const levels = (text, piece = two) =>
    Object.fromEntries(
      Object.entries(JSON.parse(text)).map(([student, entries]) => [
        student,
        entries.filter(e => e.assessmentId === piece.id).map(e => [e.tagId, e.score]),
      ]),
    );
  const saved = piece => levels(disk.get('gb-scores-' + cid), piece);

  it('queues a row for each competency, in order, and an undo queues what they held', () => {
    const before = saved();
    expect(before[sid]).toEqual(tags.map(tag => [tag, 4]));
    expect(type(two, 2)).toEqual({ saved: true });
    expect(rows()).toEqual(tags.map(tag => row(tag, 2)));
    for (const { id } of queued()) expect(id).toMatch(KEY);
    expect(new Set(queued().map(({ id }) => id)).size).toBe(2);
    expect(saved()).toEqual({ ...before, [sid]: tags.map(tag => [tag, 2]) });

    expect(door.undoLast(cid)?.cell).toMatchObject({ studentId: sid, assessmentId: two.id });
    expect(saved()).toEqual(before);
    // An undo puts back each competency, then the whole mark: every row goes twice.
    const back = tags.map(tag => row(tag, 4));
    expect(rows().slice(2)).toEqual([...back, ...back]);
  });

  it('saves the competency that changes when the last one already has the level', () => {
    door.typeRowLevel({ classId: cid, studentId: sid, assessmentId: two.id }, tags[0], 1);
    expect(type(two, 4)).toEqual({ saved: true });
    expect(rows()).toEqual([row(tags[0], 4)]);
    expect(saved()[sid]).toEqual(tags.map(each => [each, 4]));
  });

  it('saves points once', () => {
    const cell = { classId: cid, studentId: sid, assessmentId: points.id };
    expect({ ...door.typePoints(cell, 7) }).toEqual({ saved: true });
    expect(disk.writes).toHaveLength(1);
    expect(rows()).toEqual([
      ['upsert_score', expect.objectContaining({ p_enrollment_id: sid, p_assessment_id: points.id, p_value: 7 })],
    ]);
    const was = disk.writes.length;
    door.undoLast(cid);
    expect(disk.writes).toHaveLength(was + 1);
    expect(saved(points)[sid]).toEqual([[points.tag_ids[0], 3]]);
  });

  it('copies a mark on group work to the group a row at a time', () => {
    const before = saved(group);
    const members = bundle.gradebook.students.slice(0, 3).map(s => s.enrollment_id);
    expect(type(group, 1)).toEqual({ saved: true });
    const each = level => group.tag_ids.flatMap(tag => members.map(id => row(tag, level, id, group)));
    expect(rows()).toEqual(each(1));
    const after = saved(group);
    for (const student of Object.keys(before)) {
      expect(after[student]).toEqual(members.includes(student) ? group.tag_ids.map(tag => [tag, 1]) : before[student]);
    }
    expect(disk.writes).toHaveLength(4);
    door.undoLast(cid);
    expect(saved(group)).toEqual(before);
    // One member at a time, each of their rows twice.
    const back = members.flatMap(id => [...group.tag_ids, ...group.tag_ids].map(tag => row(tag, 3, id, group)));
    expect(rows().slice(6)).toEqual(back);
  });

  it('keeps what it can when the disk is full, says so, and still sends both rows', () => {
    const before = disk.get('gb-scores-' + cid);
    disk.noRoom = () => true;
    expect(type(two, 2)).toEqual({ saved: false, why: 'no room' });
    expect(disk.get('gb-scores-' + cid)).toBe(before);
    expect(rows()).toEqual(tags.map(tag => row(tag, 2)));
    expect(door.readSaving().state).toBe('problem');
  });

  it('keeps the first competency when there is room for its change and not for both', () => {
    disk.noRoom = text => levels(text)[sid].every(([, level]) => level === 1);
    expect(type(two, 1)).toEqual({ saved: false, why: 'no room' });
    expect(saved()[sid]).toEqual([
      [tags[0], 1],
      [tags[1], 4],
    ]);
    expect(rows()).toEqual(tags.map(tag => row(tag, 1)));
    expect(door.readSaving().state).toBe('problem');
  });

  it('writes the copy on this device once, however many competencies', () => {
    type(two, 2);
    expect(disk.writes).toHaveLength(1);
  });
});

describe('Demo Mode, in a class that holds grades', () => {
  const cid = 'sci8';
  const wasDemo = window.isDemoMode;
  afterAll(() => (window.isDemoMode = wasDemo));

  it('tells the screens of one student, starts a draft from the grade before, and undoes it whole', () => {
    runInThisContext(appScript('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
    window.isDemoMode = () => true;
    CURRICULUM_INDEX = newBankIndex(['SCI8']);
    seedIfNeeded();
    saveCourseConfig(cid, { ...getCourseConfig(cid), student_page_enabled: true, return_grades: 'on_return' });
    const piece = readAssessments(cid).find(
      a => a.scoring === 'levels' && !a.onRubric && !a.together && a.rows.length === 2,
    );
    const sid = readStudents(cid, 'lastName').find(
      ({ id }) =>
        !isScoreLocked(cid, id, piece.id) && getScores(cid)[id]?.filter(e => e.assessmentId === piece.id).length === 2,
    ).id;
    returnGrades(cid, piece.id, [sid]);
    const others = () => ({ ...JSON.parse(localStorage.getItem('gb-scores-' + cid)), [sid]: null });
    const own = () =>
      getScores(cid)
        [sid].filter(e => e.assessmentId === piece.id)
        .map(e => [e.tagId, e.score, e.date]);
    const [was, rest] = [own(), others()];
    const scores = was.map(([, score]) => score);
    const level = scores.includes(1) ? 4 : 1;

    const heard = [];
    const writes = [];
    const stop = hearData((what, who) => what === 'data' && heard.push(who));
    const afterWrite = GradeState.afterWrite;
    GradeState.afterWrite = (...args) => {
      writes.push([args[2], args[3]].map(copy => Object.values(copy.tags ?? {}).map(tag => tag.score ?? tag.value)));
      return afterWrite(...args);
    };
    typeLevel({ classId: cid, studentId: sid, assessmentId: piece.id }, level);
    GradeState.afterWrite = afterWrite;
    stop();

    expect(heard).toEqual([sid, sid, sid, sid]); // the scores and the draft row, for each competency
    expect(writes).toEqual([
      [scores, [level, scores[1]]],
      [
        [level, scores[1]],
        [level, level],
      ],
    ]); // each competency's step, from what the students were last given
    expect(GradeState.stateOf(cid, sid, piece.id)).toBe(GradeState.DRAFT);
    expect(own().map(([tag, score]) => [tag, score])).toEqual(was.map(([tag]) => [tag, level]));
    expect(others()).toEqual(rest);
    expect(JSON.parse(localStorage.getItem('gb-scores-' + cid))[sid]).toEqual(getScores(cid)[sid]);

    undoLast(cid);
    expect(own()).toEqual(was);
    expect(JSON.parse(localStorage.getItem('gb-scores-' + cid))[sid]).toEqual(getScores(cid)[sid]);
  });
});

/* A mark's rows can hold its Overall Comment on some and not on others: comment on one competency's level, then give the
   other. The server keeps one comment for the mark. Here the partner has only the second competency's level, and taking
   Missing off gives the student that instead of their own (a known fault: tests/gradebook-odd-marks.test.js). */
describe('⌘Z of Missing taken off a mark of their own, with the Overall Comment on one row', () => {
  const [cid, sid, partner, aid, T1, T2] = [1, 101, 102, 31, 51, 52].map(U);
  const SAYS = 'Say more.';
  const cell = { classId: cid, studentId: sid, assessmentId: aid };
  const level = (tagId, note = '', score = 4) => ({
    id: tagId,
    assessmentId: aid,
    tagId,
    score,
    mod: -1,
    note,
    date: '2026-10-01',
    type: 'formative',
  });
  const rowsNow = () => getScores(cid)[sid].map(({ tagId, score, mod, note }) => [tagId, score, mod, note]).sort(); // prettier-ignore
  let session;
  // Without the queue, each write goes straight to the recording client, in order (tests/helpers/pin-save-paths.js).
  beforeEach(() => vi.stubGlobal('v2Queue', undefined));
  afterEach(() => {
    vi.unstubAllGlobals();
    session.signOut();
    clearClass(cid);
    localStorage.clear();
  });
  /** The student's own rows, under Missing, which comes off, then `since`, then ⌘Z. `says`: the partner's comment. */
  function offAndUndone(own, since = () => {}, says = '') {
    const work = { id: aid, title: 'Lab', type: 'formative', scoreMode: 'proficiency', date: '', tagIds: [T1, T2] };
    seedClass(cid, {
      students: [sid, partner].map(id => ({ id, firstName: 'S', lastName: id })),
      assessments: [{ ...work, collaboration: 'pair', pairs: [[sid, partner]] }],
      scores: { [sid]: own, [partner]: [level(T2, says)] },
      statuses: { [sid + ':' + aid]: 'NS' },
    });
    session = signIn();
    const had = rowsNow();
    typeStatus(cell, null);
    expect(rowsNow(), 'KNOWN FAULT: their own mark is lost').toEqual([[T2, 4, -1, says]]);
    since();
    expect(undoLast(cid)).not.toBe(null);
    expect(getAssignmentStatus(cid, sid, aid)).toBe('NS');
    return had;
  }
  /** What the server holds for the student after every write so far, folded in order. */
  function onServer() {
    const held = { [T1]: null, [T2]: null, comment: null };
    for (const [name, p] of session.sent().filter(([, params]) => params.p_enrollment_id === sid)) {
      if (name === 'save_score_comment') held.comment = p.p_comment;
      if (name === 'upsert_tag_score') held[p.p_tag_id] = [p.p_value, p.p_modifier];
    }
    return held;
  }

  it.each([
    ['first', [level(T1, SAYS), level(T2)]],
    ['second', [level(T1), level(T2, SAYS)]],
  ])('puts each row back as it was, and the comment on the server: on the %s row', (_, own) => {
    const had = offAndUndone(own);
    expect(rowsNow()).toEqual(had);
    expect(onServer()).toMatchObject({ [T1]: [4, -1], comment: SAYS });
    expect([null, [4, -1]]).toContainEqual(onServer()[T2]); // never sent, or sent as it was
  });

  // The partner has the same score, so taking Missing off changed only whose it was.
  it('puts their own score back when the partner’s, the same, has been cleared since', () => {
    offAndUndone([level(T2, SAYS)], () => Grader.setLevel(cid, partner, aid, T2, 0));
    expect(rowsNow()).toEqual([[T2, 4, -1, SAYS]]);
    expect(getScores(cid)[partner].filter(({ score }) => score)).toEqual([]);
    expect(onServer()).toMatchObject({ [T2]: [4, -1], comment: SAYS });
  });

  it('puts their own comment back too when the partner’s, the same, has been cleared since', () => {
    const clears = () => {
      Grader.setLevel(cid, partner, aid, T2, 0);
      Grader.setOverallComment(cid, partner, aid, '');
    };
    offAndUndone([level(T2, SAYS)], clears, SAYS);
    expect(rowsNow()).toEqual([[T2, 4, -1, SAYS]]);
    expect(getScoreComment(cid, partner, aid)).toBe('');
    expect(onServer()).toMatchObject({ [T2]: [4, -1], comment: SAYS });
  });

  it('keeps a row changed since, and puts the comment back', () => {
    offAndUndone([level(T1, SAYS), level(T2)], () => Grader.setLevel(cid, sid, aid, T2, 2));
    expect(rowsNow().map(row => row.slice(0, 2))).toEqual([[T1, 4], [T2, 2]]); // prettier-ignore
    expect(getScoreComment(cid, sid, aid)).toBe(SAYS);
    expect(onServer()).toMatchObject({ [T1]: [4, -1], [T2]: [2, 0], comment: SAYS });
  });
});

// A mark's day decides which is the most recent (_calcGroup in shared/calc.ts). Today's page undoes the one row it edited.
describe('⌘Z and the day of a mark, on work with no date', () => {
  const [cid, sid, partner, aid, T1, T2] = [1, 101, 102, 31, 51, 52].map(U);
  const cell = { classId: cid, studentId: sid, assessmentId: aid };
  const OLD = '2026-10-01';
  const mark = tagId => ({ id: tagId, assessmentId: aid, tagId, score: 3, mod: 0, date: OLD, type: 'formative' });
  const saved = tagId => {
    const { score, date } = getScores(cid)[sid].find(entry => entry.tagId === tagId);
    return [score, date];
  };
  let session;
  /** `paired`: they share the grade with a partner, who is Missing. */
  function seed({ paired = false } = {}) {
    const work = { id: aid, title: 'Lab', type: 'formative', scoreMode: 'proficiency', date: '', tagIds: [T1, T2] };
    seedClass(cid, {
      students: [sid, partner].map(id => ({ id, firstName: 'S', lastName: id })),
      assessments: [paired ? { ...work, collaboration: 'pair', pairs: [[sid, partner]] } : work],
      scores: { [sid]: [mark(T1), mark(T2)] },
      statuses: paired ? { [partner + ':' + aid]: 'NS' } : {},
    });
    session = signIn();
  }
  afterEach(() => {
    session.signOut();
    clearClass(cid);
    localStorage.clear();
  });

  it('leaves the day of another competency marked again since, at the same level', () => {
    seed();
    typeRowLevel(cell, T1, null);
    clearScore(cell);
    Grader.setLevel(cid, sid, aid, T2, 3); // on another device, which ⌘Z does not take back
    const again = saved(T2);
    expect(again[1] > OLD).toBe(true);

    expect(undoLast(cid)).toBe(null); // Clear Score: the newer mark stays
    expect(undoLast(cid)).not.toBe(null);
    expect(saved(T1)).toEqual([3, OLD]);
    expect(saved(T2)).toEqual(again);
  });

  // Without the Excused, a cleared mark given again keeps its day: undoing it leaves that so.
  it('of Excused on shared work leaves cleared marks their day, for the next one', () => {
    seed({ paired: true });
    for (const row of [T1, T2]) typeRowLevel(cell, row, null);
    typeStatus(cell, 'excused');
    expect(undoLast(cid)).not.toBe(null);
    typeRowLevel(cell, T1, 2);
    expect(saved(T1)).toEqual([2, OLD]);
  });
});
