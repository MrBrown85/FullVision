/**
 * The door (data-api/, docs/data-api.md), run as the Mac app runs it: packed by scripts/build-door-pack.mjs, with only
 * what the app gives Apple's JavaScript engine. Everything here goes through the door alone. e2e/door.spec.js does the
 * same in a browser, and ios/TeacherKit's tests in the Mac's own engine.
 */
import { readFileSync } from 'node:fs';
import { runInContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { packDoorForMac } from '../scripts/build-door-pack.mjs';
import { packedFiles } from '../scripts/build-teacher-pack.mjs';
import { syntheticClass } from './eval-fixture.js';
import { fakeHost, runPack, serverWith, settle } from './helpers/teacher-pack.js';

const plain = value => JSON.parse(JSON.stringify(value));
async function run(options) {
  const { ctx } = await runPack({ pack: packDoorForMac, ...options });
  ctx.FullVisionTeacher.setOnline(options.host.online); // the app says so as it starts
  return ctx;
}
const savesOf = host => host.requests.filter(r => /upsert_tag_score$/.test(r.path)).map(r => r.body);

async function until(check) {
  for (let i = 0; i < 100 && !check(); i++) await settle(20);
  expect(check()).toBe(true);
}

describe('a signed-in teacher', () => {
  let host, door, news, classId, cell, row;

  beforeEach(async () => {
    host = serverWith(syntheticClass());
    door = (await run({ host })).FullVisionDoor;
    classId = await door.openFullVision();
    const piece = door.readAssessments(classId)[0];
    row = piece.rows[0].id;
    cell = { classId, studentId: door.readStudents(classId, 'lastName')[0].id, assessmentId: piece.id };
    news = [];
    door.onChange(n => news.push(plain(n)));
  });

  it('opens a class, saves a mark, and hears that the server has it', async () => {
    expect(door.readClass(classId)).toMatchObject({ id: classId, gradingStyle: 'letter' });
    const before = door.readMark(cell).levels[row].level;
    const level = before === 2 ? 3 : 2;
    const grade = door.readGrade(classId, cell.studentId).text;

    expect(plain(door.setLevel(cell, row, { level, plusMinus: 1 }))).toEqual({ saved: true });
    // Read back at once, before anything is sent, with the grade worked out again.
    expect(plain(door.readMark(cell).levels[row])).toEqual({ level, plusMinus: 1 });
    expect(door.readGrade(classId, cell.studentId).text).not.toBe(grade);
    expect(door.readSaving().state).toBe('saving');

    await until(() => door.readSaving().state === 'saved');
    expect(savesOf(host)).toEqual([
      expect.objectContaining({
        p_enrollment_id: cell.studentId,
        p_assessment_id: cell.assessmentId,
        p_tag_id: row,
        p_value: level,
        p_modifier: 1,
      }),
    ]);
    expect(news.some(n => n.data)).toBe(true);
    expect(news.at(-1).saving).toBe(true);
  });

  it('opens a class asked for twice at once, for both', async () => {
    expect(await Promise.all([door.openClass(classId), door.openClass(classId)])).toEqual([true, true]);
  });

  it('keeps a mark with no internet, says so, and sends it once when it is back', async () => {
    host.online = false;
    const { FullVisionTeacher } = await openAgain();
    FullVisionTeacher.setOnline(false);
    door.setLevel(cell, row, { level: 1, plusMinus: 0 });
    await until(() => door.readSaving().state === 'problem');
    expect(door.readSaving().words).toMatch(/^Offline/);

    host.online = true;
    FullVisionTeacher.setOnline(true);
    await until(() => door.readSaving().state === 'saved');
    expect(savesOf(host)).toHaveLength(1);
  });

  /* The same class in a second run, so the test holds the app's own switches (FullVisionTeacher) too. */
  async function openAgain() {
    host.online = true;
    const ctx = await run({ host });
    door = ctx.FullVisionDoor;
    await door.openFullVision();
    host.online = false;
    return ctx;
  }

  it('gives a read back unchanged until its own answer changes, then tells once', async () => {
    const students = door.readStudents(classId, 'lastName');
    const mark = door.readMark(cell);
    expect(door.readMark(cell)).toBe(mark);
    door.setLevel(cell, row, { level: mark.levels[row].level === 1 ? 2 : 1, plusMinus: 0 });
    expect(door.readMark(cell)).not.toBe(mark);
    expect(door.readStudents(classId, 'lastName')).toBe(students);
    expect(news).toEqual([]);
    await Promise.resolve();
    expect(news.filter(n => n.data)).toHaveLength(1);
  });

  it('says why a mark was not saved, and sends nothing', () => {
    const level = { level: 3, plusMinus: 0 };
    const why = saved => plain(saved).why;
    expect(why(door.setLevel({ ...cell, classId: 'other' }, row, level))).toBe('not allowed');
    expect(why(door.setLevel({ ...cell, studentId: 'nobody' }, row, level))).toBe('not found');
    expect(why(door.setLevel(cell, 'no-such-row', level))).toBe('not found');
    expect(why(door.setPoints(cell, 5))).toBe('wrong kind of mark');
    expect(savesOf(host)).toEqual([]);

    expect(door.setStatus(cell, 'excused').saved).toBe(true);
    expect(door.readMark(cell)).toMatchObject({ status: 'excused', locked: true });
    expect(why(door.setLevel(cell, row, level))).toBe('locked');
    expect(door.setStatus(cell, null).saved).toBe(true);
    expect(door.setLevel(cell, row, level).saved).toBe(true);
  });

  it('refuses a score that cannot be one, as the score boxes do', async () => {
    const demo = (await run({ host: fakeHost() })).FullVisionDoor;
    const demoClass = await demo.openDemo();
    const piece = demo.readAssessments(demoClass).find(a => a.scoring === 'points');
    const on = {
      classId: demoClass,
      studentId: demo.readStudents(demoClass, 'lastName')[0].id,
      assessmentId: piece.id,
    };
    demo.setStatus(on, null);
    demo.setPoints(on, 1);
    for (const points of [-1, NaN, Infinity, piece.outOf * 2 + 1])
      expect(plain(demo.setPoints(on, points)), String(points)).toEqual({ saved: false, why: 'not a possible mark' });
    expect(demo.readMark(on).points).toBe(1);
    expect(demo.setPoints(on, piece.outOf * 2).saved).toBe(true); // extra credit stops at twice the total
    expect(plain(door.setLevel(cell, row, { level: 5, plusMinus: 0 })).why).toBe('not a possible mark');
  });

  it('says there is no room when the device is full, not that the work is locked', async () => {
    const ctx = await run({ host });
    door = ctx.FullVisionDoor;
    await door.openFullVision();
    const setItem = ctx.localStorage.setItem;
    ctx.localStorage.setItem = () => {
      throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    };
    expect(plain(door.setLevel(cell, row, { level: 3, plusMinus: 1 })).why).toBe('no room');
    expect(plain(door.setStatus(cell, 'late')).why).toBe('no room');
    expect(door.readSaving().state).toBe('problem');
    ctx.localStorage.setItem = setItem;
  });

  it('gives the same answer about the saves until it changes, as React needs', () => {
    expect(door.readSaving()).toBe(door.readSaving());
  });

  it('tells every screen, though one of them fails', async () => {
    const ctx = await run({ host });
    door = ctx.FullVisionDoor;
    await door.openFullVision();
    await settle(20);
    const failed = [];
    ctx.queueMicrotask = fn =>
      // where the failure is raised again, for Sentry
      void Promise.resolve()
        .then(fn)
        .catch(e => failed.push(e.message));
    let told = 0;
    door.onChange(() => {
      throw new Error('a broken screen');
    });
    door.onChange(() => told++);
    door.setLevel(cell, row, { level: 1, plusMinus: 0 });
    await settle(20);
    expect(told).toBeGreaterThan(0);
    expect(failed).toContain('a broken screen');
  });

  it('opens no class that is not theirs, and stays where it is', async () => {
    expect(await door.openClass('nope')).toBe(false);
    expect(door.openClassId()).toBe(classId);
    expect(door.accessTo('toString')).toBe('none');
  });

  it('starts Demo Mode only before a class is opened, so no real student is left in memory', async () => {
    await expect(door.openDemo()).rejects.toThrow('fresh start');
    expect(door.openClassId()).toBe(classId);
  });

  it('may do everything in their own class and nothing in another', () => {
    expect(door.accessTo(classId)).toBe('manage');
    expect(door.accessTo('other')).toBe('none');
  });
});

it('brings the Mac a class’s bulletins, and has its screens read again only when they say something new', async () => {
  const host = serverWith(syntheticClass());
  const said = {
    id: 'e2e00000-0000-4000-8000-000000000001',
    kind: 'announcement',
    body: 'Bring a calculator.',
    files: [],
    posted_at: '2026-10-17T04:00:00Z',
  };
  let seen = 0;
  host.answers.list_bulletins = () => ({ bulletins: [{ ...said, seen, can_see: 3 }], can_see: 3, page_on: true });
  const { FullVisionDoor: door, FullVisionRules: rules } = await run({ host });
  const classId = await door.openFullVision();
  const seenNow = () => rules.readBulletinsPage(classId).feed.sections[0]?.cards[0].bulletin.seen.words;
  const ticket = door.followBulletins(classId);
  await until(() => seenNow() === 'Not Seen Yet');
  await settle(20);

  let changes = 0;
  door.onChange(({ data }) => (changes += Number(data)));
  const asks = () => host.requests.filter(({ path }) => path.endsWith('/list_bulletins')).length;
  const askAgain = async () => {
    const before = asks();
    door.refreshBulletins(classId);
    await until(() => asks() > before);
    await settle(20);
    return changes;
  };
  expect(await askAgain()).toBe(0);
  seen = 1;
  expect(await askAgain()).toBe(1);
  expect(seenNow()).toBe('Seen by 1 of 3');
  door.leaveBulletins(ticket); // or its timer keeps the test open
});

it('shows a class made in another tab under its new id', async () => {
  const host = serverWith(syntheticClass());
  const storage = new Map();
  const ctx = await run({ host, storage });
  const door = ctx.FullVisionDoor;
  const classId = await door.openFullVision();
  await settle(20);
  const names = () => door.readPicker(classId).map(c => c.id);
  expect(names()).toEqual([classId]);
  // The other tab wrote the shared copy, then sent word (shared/data.ts, _applyRemoteRekey).
  const made = 'f0000000-0000-4000-8000-000000000001';
  const courses = JSON.parse(storage.get('gb-courses'));
  storage.set('gb-courses', JSON.stringify({ ...courses, [made]: { ...courses[classId], id: made } }));
  ctx._applyRemoteRekey({ cid: 'c123', kind: 'course', localId: 'c123', serverId: made });
  expect(names()).toContain(made);
});

it('loses new work whose rubric was deleted elsewhere, if this device has not heard: refused once, then gone on the next visit', async () => {
  const bundle = syntheticClass();
  const rubric = 'e0000000-0000-4000-8000-000000000900';
  bundle.rubrics.rubrics.push({ id: rubric, name: 'Lab Report' });
  const host = serverWith(bundle);
  // As the database refuses a rubric that is not there (assessment_rubric_id_fkey).
  const { request } = host;
  const sent = [];
  host.request = (json, done, file) => {
    const { path, body } = JSON.parse(json);
    if (!path.endsWith('/create_assessment')) return request(json, done, file);
    sent.push(body.p_rubric_id);
    const refusal = { code: '23503', message: 'violates foreign key constraint "assessment_rubric_id_fkey"' };
    setTimeout(() => done(409, JSON.stringify(refusal)), 0);
  };
  const storage = new Map();
  const open = async () => {
    const door = (await run({ host, storage })).FullVisionDoor;
    const classId = await door.openFullVision();
    await settle(50);
    return { door, titles: () => door.readAssessments(classId).map(({ title }) => title), classId };
  };

  const first = await open();
  expect(first.door.readRubrics(first.classId).map(({ id }) => id)).toEqual([rubric]);
  const work = { id: 'anew', title: 'Lab', description: '', categoryId: bundle.gradebook.categories[0].id };
  const rest = { moduleId: null, assigned: '', due: '', scoring: 'rubric', outOf: null, competencyIds: [] };
  const together = { way: 'individual', leftOut: [], pairs: [], groups: [], groupCount: 4 };
  const more = { kind: 'written', core: [], factor: 1, showsFactored: false, together };
  expect(first.door.createAssessment(first.classId, { ...work, ...rest, ...more, rubricId: rubric })).toBe('created');
  await until(() => first.door.readSaving().state === 'problem');
  expect(sent).toEqual([rubric]);
  expect(first.titles()).toContain('Lab'); // on screen, and marked only by the sync dot

  bundle.rubrics.rubrics.pop(); // the next visit hears of it
  bundle.version += 1;
  const second = await open();
  await until(() => second.door.readSaving().state === 'saved');
  expect(sent).toHaveLength(1); // a refused create is never sent again
  expect(second.titles()).not.toContain('Lab');
});

describe('signing in and out on the Mac', () => {
  const start = async options => (await run(options)).FullVisionDoor;

  it('says the day an account will be deleted, and keeps it when asked', async () => {
    const host = serverWith(syntheticClass());
    const door = await start({ host });
    expect(await door.readDeletionDay()).toBe(null);
    host.answers.bootstrap_teacher = () => ({ id: 'x', deleted_at: '2026-12-01T18:00:00Z' });
    expect(await door.readDeletionDay()).toBe('December 31, 2026');
    await door.restoreAccount();
    expect(host.requests.at(-1).path).toBe('/rest/v1/rpc/restore_teacher');
  });

  it('signs out with nothing left on the device, the photos waiting to be sent included', async () => {
    const host = serverWith(syntheticClass());
    const storage = new Map();
    const door = await start({ host, storage });
    await door.openSignedIn();
    expect(door.readTeacherName()).toBe('teacher');
    let areFilesGone = false;
    host.files.clear = () => (areFilesGone = true);
    expect(await door.signOut(false)).toBe(null);
    expect(host.signedIn).toBe(false);
    expect([...storage.keys()].filter(key => /^(gb|fv|sb)[-_]/.test(key))).toEqual([]);
    expect(areFilesGone).toBe(true);
  });

  it('says what signing out would lose, and stays', async () => {
    const host = serverWith(syntheticClass());
    const ctx = await run({ host });
    const door = ctx.FullVisionDoor;
    const classId = await door.openSignedIn();
    host.online = false;
    ctx.FullVisionTeacher.setOnline(false);
    const piece = door.readAssessments(classId)[0];
    const cell = { classId, studentId: door.readStudents(classId, 'lastName')[0].id, assessmentId: piece.id };
    door.setLevel(cell, piece.rows[0].id, { level: 1, plusMinus: 0 });
    expect(await door.signOut(false)).toMatch(/^1 change hasn’t reached the server yet/);
    expect(host.signedIn).toBe(true);
    expect(await door.signOut(true)).toBe(null);
  });

  it('never shows a signed-in teacher the sample class as theirs, with no internet and nothing saved', async () => {
    const host = serverWith(syntheticClass());
    host.online = false;
    const door = await start({ host });
    await expect(door.openSignedIn()).rejects.toThrow('could not be read');
    expect(door.openClassId()).toBe(null);
  });

  it('forgets the classes when the session ends, and keeps what waits to be sent', async () => {
    const storage = new Map([
      ['gb-courses', '{}'],
      ['gb_wide', '1'],
      ['fv-sync-queue', '[]'],
    ]);
    const door = await start({ host: serverWith(syntheticClass()), storage });
    door.forgetClasses();
    expect([...storage.keys()].filter(key => /^gb/.test(key))).toEqual([]);
    expect(storage.has('fv-sync-queue')).toBe(true);
  });
});

describe('live changes on the Mac', () => {
  /** The app's wire, with what was said down it. */
  function wire(host) {
    const said = [];
    host.live = {
      open(address, heard) {
        said.push(address);
        setTimeout(() => heard('open', ''), 0);
        return 1;
      },
      say: (line, words) => void said.push(JSON.parse(words)),
      hangUp() {},
    };
    return said;
  }

  it("listens to the open class alone, with the teacher's token, at the server's live address", async () => {
    const host = serverWith(syntheticClass());
    const said = wire(host);
    const classId = await (await run({ host })).FullVisionDoor.openSignedIn();
    await until(() => said.length > 1);
    expect(said[0]).toMatch(/^wss:\/\/[^/]+\/realtime\/v1\/websocket\?apikey=[^&]+&vsn=/);
    const [, , topic, event, payload] = said[1];
    expect([topic, event]).toEqual(['realtime:course-sync-' + classId, 'phx_join']);
    expect(payload.access_token).toBe(JSON.parse(host.session()).access_token);
    expect(payload.config.postgres_changes).toEqual([
      { event: '*', schema: 'public', table: 'course_sync_cursor', filter: 'course_id=eq.' + classId },
    ]);
  });

  it('opens no line in Demo Mode', async () => {
    const host = fakeHost();
    host.signedIn = false;
    const said = wire(host);
    await (await run({ host })).FullVisionDoor.openDemo();
    await settle(50);
    expect(said).toEqual([]);
  });
});

describe('Demo Mode', () => {
  it('takes every kind of mark, keeps them through a restart and sends nothing', async () => {
    const host = fakeHost();
    host.signedIn = false;
    const storage = new Map();
    const door = (await run({ host, storage })).FullVisionDoor;
    const classId = await door.openDemo();
    const studentId = door.readStudents(classId, 'firstName')[0].id;
    const work = door.readAssessments(classId);
    const cellOn = scoring => ({ classId, studentId, assessmentId: work.find(a => a.scoring === scoring).id });
    const rubric = work.find(a => a.scoring === 'levels' && a.rows.length > 1);
    const rubricCell = { classId, studentId, assessmentId: rubric.id };

    for (const c of [cellOn('points'), rubricCell]) door.setStatus(c, null);
    expect(door.setPoints(cellOn('points'), 0).saved).toBe(true);
    expect(door.setLevel(rubricCell, rubric.rows[1].id, { level: 4, plusMinus: -1 }).saved).toBe(true);
    expect(door.setComment(rubricCell, 'Clear diagram.').saved).toBe(true);
    door.showTerm(classId, door.readTerms(classId)[0].number);
    expect(door.readTermShown(classId)).toBe(door.readTerms(classId)[0].number);

    const again = (await run({ host, storage })).FullVisionDoor;
    expect(await again.openFullVision()).toBe(classId);
    expect(again.readMark(cellOn('points')).points).toBe(0);
    expect(again.readCellShown(classId, studentId, cellOn('points').assessmentId)).toMatchObject({ kind: 'points' });
    expect(plain(again.readMark(rubricCell).levels[rubric.rows[1].id])).toEqual({ level: 4, plusMinus: -1 });
    expect(again.readMark(rubricCell).comment).toBe('Clear diagram.');
    expect(host.requests).toEqual([]);
  });
});

it("gives the Gradebook's Overall and averages, and follows a mark at once", async () => {
  const door = (await run({ host: fakeHost() })).FullVisionDoor;
  const classId = await door.openDemo();
  const piece = door.readAssessments(classId).find(a => a.scoring === 'points');
  const students = door.readStudents(classId, 'lastName');
  for (const { id } of students) {
    const cell = { classId, studentId: id, assessmentId: piece.id };
    door.setStatus(cell, null);
    door.setPoints(cell, piece.outOf);
  }
  expect(plain(door.readClassAverage(classId, piece.id))).toEqual({ text: `${piece.outOf}/${piece.outOf}`, level: 4 });
  const { grades, sortsBy } = plain(door.readOverall(classId, students[0].id));
  expect(grades.map(g => g.text).join(' · ')).toBe(door.readGrade(classId, students[0].id).text);
  expect(sortsBy).toBeGreaterThan(0);
  expect(door.readClassOverall(classId).level).toBeGreaterThan(0);
  expect(plain(door.readClassAverage(classId, 'no-such-piece'))).toEqual({ text: '', level: 0 });
});

it("gives the Mac the Gradebook's page rules, on the same class the door reads", async () => {
  const ctx = await run({ host: fakeHost() });
  const [door, rules] = [ctx.FullVisionDoor, ctx.FullVisionRules];
  const classId = await door.openDemo();
  const students = plain(door.readStudents(classId, 'lastName'));
  const sheet = plain(rules.readSheet(classId, rules.firstChoices()));
  expect(sheet.rows.map(row => row.student)).toEqual(students);
  // Newest first, so the same work in another order.
  const ids = door.readAssessments(classId).map(a => a.id);
  expect(sheet.pieces.map(piece => piece.assessment.id).sort()).toEqual(ids.sort());
  const cell = { classId, studentId: students[0].id, assessmentId: sheet.pieces[0].assessment.id };
  expect(sheet.rows[0].marks[0].shown).toEqual(plain(door.readCellShown(classId, cell.studentId, cell.assessmentId)));
  // The other view, and the rules a screen asks one at a time.
  const [{ id }] = plain(door.readStudents(classId, 'lastName'));
  const report = plain(rules.readReportParts(classId, id, 1, 'Term 1', rules.firstReportChoices()));
  expect(report.state).toBe('here');
  expect(report.parts.courseGrade.grade).toBe(plain(door.readReportCard(classId, id, 1)).card.courseGrade);
  expect(report.parts.assessments.groups[0].rows.length).toBeGreaterThan(0);
  const byRow = plain(rules.readSheet(classId, { ...rules.firstChoices(), view: 'competencies' }));
  expect(byRow.pieces.flatMap(piece => piece.columns).every(column => column.row)).toBe(true);
  expect(plain(rules.stepped('scores', { row: 0, column: 0 }, 'ArrowDown', false, 27, 5))).toEqual({
    place: { row: 1, column: 0 },
    leaves: false,
  });
  expect(rules.titleAt(48 * 2 + 30, 20, [48, 96, 144, 192, 240])).toBe(2);
});

describe('typing in the Gradebook', () => {
  let door, classId, on, kept;

  beforeEach(async () => {
    const ctx = await run({ host: fakeHost() });
    door = ctx.FullVisionDoor;
    classId = await door.openDemo();
    kept = () => JSON.parse(ctx.localStorage.getItem(`gb-rubric-checks-${classId}`) ?? '{}');
    const studentId = door.readStudents(classId, 'lastName')[0].id;
    on = test => ({ classId, studentId, assessmentId: door.readAssessments(classId).find(test).id, rowId: null });
  });

  it('takes the last score back, one at a time, with the comment that was there', () => {
    const cell = on(a => a.scoring === 'points');
    door.setStatus(cell, null);
    door.setPoints(cell, 3);
    door.setComment(cell, 'Show your steps.');
    expect(door.typePoints(cell, 4).saved).toBe(true);
    expect(door.typePoints(cell, null).saved).toBe(true);
    expect(plain(door.undoLast(classId))).toEqual({ cell });
    expect(door.readMark(cell).points).toBe(4);
    door.undoLast(classId);
    expect(door.readMark(cell)).toMatchObject({ points: 3, comment: 'Show your steps.' });
    expect(door.undoLast(classId)).toBe(null);
  });

  it('leaves a cell alone that has changed since, and puts no score back under Missing', () => {
    const cell = on(a => a.scoring === 'points');
    door.setStatus(cell, null);
    door.typePoints(cell, 4);
    door.setPoints(cell, 5);
    expect(door.undoLast(classId)).toBe(null);
    expect(door.readMark(cell).points).toBe(5);
    door.typePoints(cell, null);
    door.setStatus(cell, 'missing');
    door.undoLast(classId);
    expect(door.readMark(cell).points).toBe(null);
  });

  it('keeps both scores when undo is asked for under Missing, and undoes once it is off', () => {
    const cell = on(a => a.scoring === 'points');
    door.setStatus(cell, null);
    door.setPoints(cell, 3);
    door.typePoints(cell, 4);
    door.setStatus(cell, 'missing');
    expect(door.undoLast(classId)).toBe(null);
    door.setStatus(cell, null);
    expect(door.readMark(cell).points).toBe(4);
    door.undoLast(classId);
    expect(door.readMark(cell).points).toBe(3);
  });

  it('passes over an edit that changed nothing, which leaves Redo as it was', () => {
    const cell = on(a => a.scoring === 'points');
    const points = () => door.readMark(cell).points;
    door.setStatus(cell, null);
    door.setPoints(cell, 3);
    door.typePoints(cell, 4);
    expect(door.typePoints(cell, 4).saved).toBe(true);
    door.undoLast(classId);
    expect(points()).toBe(3);
    door.typePoints(cell, 3);
    door.redoLast(classId);
    expect(points()).toBe(4);
  });

  it('keeps the comment when a score is typed away', () => {
    for (const [scoring, give, clear] of [
      ['points', c => door.setPoints(c, 3), c => door.typePoints(c, null)],
      ['complete', c => door.setComplete(c, true), c => door.typeComplete(c, null)],
    ]) {
      const cell = on(a => a.scoring === scoring);
      door.setStatus(cell, null);
      give(cell);
      door.setComment(cell, 'Show your steps.');
      expect(clear(cell).saved).toBe(true);
      expect(door.readMark(cell)).toMatchObject({ points: null, complete: null, comment: 'Show your steps.' });
    }
  });

  it('takes back a level on one competency though another on the work has changed since (J3)', () => {
    const cell = on(a => a.scoring === 'levels' && !a.onRubric && a.rows.length > 1);
    const [first, second] = door
      .readAssessments(classId)
      .find(a => a.id === cell.assessmentId)
      .rows.map(r => r.id);
    const levels = () => [first, second].map(row => door.readMark(cell).levels[row]?.level);
    door.setStatus(cell, null);
    door.typeLevel(cell, 2);
    door.typeRowLevel(cell, first, 3);
    door.setLevel(cell, second, { level: 4, plusMinus: 0 });
    expect(plain(door.undoLast(classId))).toEqual({ cell: { ...cell, rowId: first } });
    expect(levels()).toEqual([2, 4]);
    // The edit to the whole piece is held to all of it.
    expect(door.undoLast(classId)).toBe(null);
    expect(levels()).toEqual([2, 4]);
  });

  it('takes back an edit of the whole work beside a newer mark it had not touched, never over one it had (J3)', () => {
    const cell = on(a => a.scoring === 'levels' && !a.onRubric && a.rows.length > 1);
    const rows = door.readAssessments(classId).find(a => a.id === cell.assessmentId).rows;
    const levels = () => rows.map(({ id }) => door.readMark(cell).levels[id]?.level ?? null);
    const onAnotherDevice = (row, level) => door.setLevel(cell, row.id, { level, plusMinus: 0 });
    const rest = value => rows.slice(2).map(() => value);
    door.setStatus(cell, null);
    // Cleared, with the second blank all along.
    for (const [newer, isBack, after] of [
      [rows[1], true, [1, 4, ...rest(null)]],
      [rows[0], false, [4, null, ...rest(null)]],
    ]) {
      door.clearScore(cell);
      onAnotherDevice(rows[0], 1);
      door.clearScore(cell);
      onAnotherDevice(newer, 4);
      expect(door.undoLast(classId) !== null).toBe(isBack);
      expect(levels()).toEqual(after);
    }
    // One level for them all, which the second had already.
    for (const [newer, isBack, after] of [
      [rows[1], true, [1, 4, ...rest(2)]],
      [rows[0], false, [4, 2, ...rest(2)]],
    ]) {
      door.typeLevel(cell, 2);
      onAnotherDevice(rows[0], 1);
      door.typeLevel(cell, 2);
      onAnotherDevice(newer, 4);
      expect(door.undoLast(classId) !== null).toBe(isBack);
      expect(levels()).toEqual(after);
    }
  });

  it('does again what undo took back, one at a time, until something new is done (J8)', () => {
    const cell = on(a => a.scoring === 'points');
    const points = () => door.readMark(cell).points;
    door.setStatus(cell, null);
    door.setPoints(cell, 3);
    expect(door.redoLast(classId)).toBe(null);
    door.typePoints(cell, 4);
    door.typePoints(cell, 5);
    door.undoLast(classId);
    door.undoLast(classId);
    expect(points()).toBe(3);
    expect(plain(door.redoLast(classId))).toEqual({ cell });
    expect(points()).toBe(4);
    expect(door.redoLast('another-class')).toBe(null);
    door.redoLast(classId);
    expect(points()).toBe(5);
    expect(door.redoLast(classId)).toBe(null);
    // What was done again can be taken back again.
    door.undoLast(classId);
    expect(points()).toBe(4);
    door.typePoints(cell, 6);
    expect(door.redoLast(classId)).toBe(null);
    expect(points()).toBe(6);
    // Something new on another student's work ends it too, though this cell could take it.
    door.undoLast(classId);
    const other = { ...cell, studentId: door.readStudents(classId, 'lastName')[1].id };
    door.setStatus(other, null);
    door.typePoints(other, 2);
    expect(door.redoLast(classId)).toBe(null);
    expect(points()).toBe(4);
  });

  it('does nothing again over newer work, or under Missing (J8)', () => {
    const cell = on(a => a.scoring === 'points');
    door.setStatus(cell, null);
    door.setPoints(cell, 3);
    door.typePoints(cell, 4);
    door.undoLast(classId);
    door.setPoints(cell, 5);
    expect(door.redoLast(classId)).toBe(null);
    expect(door.readMark(cell).points).toBe(5);
    door.typePoints(cell, 4);
    door.undoLast(classId);
    door.setStatus(cell, 'missing');
    expect(door.redoLast(classId)).toBe(null);
    door.setStatus(cell, null);
    expect(door.readMark(cell).points).toBe(5);
  });

  it('does not clear or score a whole work again over a newer mark on another competency (J8)', () => {
    const cell = on(a => a.scoring === 'levels' && !a.onRubric && a.rows.length > 1);
    const rows = door.readAssessments(classId).find(a => a.id === cell.assessmentId).rows;
    const levels = () => rows.map(({ id }) => door.readMark(cell).levels[id]?.level ?? null);
    const onAnotherDevice = (row, level) => door.setLevel(cell, row.id, { level, plusMinus: 0 });
    const rest = rows.slice(2).map(() => null);
    door.setStatus(cell, null);
    for (const [edit, isAfterUndo] of [
      [door.clearScore, false],
      [door.clearScore, true],
      [c => door.typeLevel(c, null), false],
    ]) {
      door.clearScore(cell);
      onAnotherDevice(rows[0], 1);
      edit(cell);
      if (!isAfterUndo) onAnotherDevice(rows[1], 1);
      expect(plain(door.undoLast(classId))).toEqual({ cell });
      if (isAfterUndo) onAnotherDevice(rows[1], 1);
      expect(levels()).toEqual([1, 1, ...rest]);
      expect(door.redoLast(classId)).toBe(null);
      expect(levels()).toEqual([1, 1, ...rest]);
    }
    // One competency's own edit is still done again beside it.
    door.typeRowLevel(cell, rows[0].id, 3);
    door.undoLast(classId);
    onAnotherDevice(rows[1], 2);
    expect(plain(door.redoLast(classId))).toEqual({ cell: { ...cell, rowId: rows[0].id } });
    expect(levels()).toEqual([3, 2, ...rest]);
    // Nothing newer: the whole work is cleared again.
    door.clearScore(cell);
    door.undoLast(classId);
    expect(plain(door.redoLast(classId))).toEqual({ cell });
    expect(levels()).toEqual([null, null, ...rest]);
  });

  it('gives a level to every competency of the work, and refuses one on a rubric', () => {
    const cell = on(a => a.scoring === 'levels' && !a.onRubric);
    door.setStatus(cell, null);
    expect(door.typeLevel(cell, 3).saved).toBe(true);
    expect(Object.values(door.readMark(cell).levels).every(({ level }) => level === 3)).toBe(true);
    expect(
      door.typeLevel(
        on(a => a.onRubric),
        3,
      ),
    ).toMatchObject({ saved: false });
  });

  it('clears a score and keeps its comment, and puts back that one alone', () => {
    const [cell, other] = [on(a => a.scoring === 'points'), on(a => a.scoring === 'levels' && !a.onRubric)];
    for (const c of [cell, other]) door.setStatus(c, null);
    door.setPoints(cell, 3);
    door.setComment(cell, 'Show your steps.');
    expect(door.hasScore(cell)).toBe(true);
    expect(door.clearScore(cell).saved).toBe(true);
    expect(door.hasScore(cell)).toBe(false);
    expect(door.readMark(cell)).toMatchObject({ points: null, comment: 'Show your steps.' });
    const cleared = door.lastChange(classId);
    door.typeLevel(other, 2);
    expect(door.canUndo(cleared)).toBe(true);
    expect(plain(door.undoChange(cleared))).toEqual({ cell });
    expect(door.readMark(cell)).toMatchObject({ points: 3, comment: 'Show your steps.' });
    expect(Object.values(door.readMark(other).levels).every(({ level }) => level === 2)).toBe(true);
    expect(door.canUndo(cleared)).toBe(false);
    expect(door.undoChange(cleared)).toBe(null);
  });

  it('clears a rubric with its ticks, and puts the ticks back', () => {
    const everyone = door.readStudents(classId, 'lastName').map(({ id }) => id);
    const [key] = Object.entries(kept()).find(([on, ticks]) => ticks.length > 0 && everyone.includes(on.split(':')[0]));
    const [studentId, assessmentId] = key.split(':');
    const [cell, ticks] = [{ classId, studentId, assessmentId, rowId: null }, kept()[key]];
    const { levels } = door.readMark(cell);
    expect(door.clearScore(cell).saved).toBe(true);
    expect(door.hasScore(cell)).toBe(false);
    expect(kept()[key] ?? []).toEqual([]);
    door.undoLast(classId);
    expect(door.readMark(cell).levels).toEqual(levels);
    expect(kept()[key].toSorted()).toEqual(ticks.toSorted());
    door.redoLast(classId);
    expect(door.hasScore(cell)).toBe(false);
    expect(kept()[key] ?? []).toEqual([]);
  });

  it('will not clear a kept score under Missing or Excused', () => {
    const cell = on(a => a.scoring === 'points');
    door.setStatus(cell, null);
    door.setPoints(cell, 3);
    door.setStatus(cell, 'missing');
    for (const clear of [door.clearScore, c => door.typePoints(c, null)]) {
      expect(plain(clear(cell))).toEqual({ saved: false, why: 'locked' });
    }
    door.setStatus(cell, null);
    expect(door.readMark(cell).points).toBe(3);
  });

  it('scores one competency at a time, with + or − where the level has it, and takes each back alone', () => {
    const cell = on(a => a.scoring === 'levels' && !a.onRubric && a.rows.length > 1);
    const [first, second] = door
      .readAssessments(classId)
      .find(a => a.id === cell.assessmentId)
      .rows.map(r => r.id);
    const shown = row => door.readRowShown(classId, cell.studentId, cell.assessmentId, row);
    door.setStatus(cell, null);
    door.clearScore(cell);
    expect(door.typePlusMinus(cell, first, 1)).toBe(null);
    expect(door.typeRowLevel(cell, first, 4).saved).toBe(true);
    expect(door.typePlusMinus(cell, first, 1)).toBe(null);
    expect(door.typePlusMinus(cell, first, -1).saved).toBe(true);
    expect(shown(first)).toMatchObject({ text: '4−', level: 4, mixed: false });
    expect(shown(second)).toMatchObject({ text: '', level: 0 });
    door.typePlusMinus(cell, first, -1);
    expect(shown(first).text).toBe('4');

    door.typeRowLevel(cell, second, 2);
    expect(door.typeRowLevel(cell, first, null).saved).toBe(true);
    expect(door.hasScore({ ...cell, rowId: first })).toBe(false);
    expect(door.hasScore({ ...cell, rowId: second })).toBe(true);
    expect(plain(door.undoLast(classId))).toEqual({ cell: { ...cell, rowId: first } });
    expect([shown(first).text, shown(second).text]).toEqual(['4', '2']);
    expect(door.typeRowLevel(cell, 'no-such-row', 3)).toMatchObject({ saved: false });
  });

  it('marks only the blank cells it was asked about, and takes off only the ones that have not changed (Gradebook I6, Class Results F8)', () => {
    const { assessmentId } = on(a => a.scoring === 'points');
    const cell = studentId => ({ classId, studentId, assessmentId });
    const status = studentId => door.readMark(cell(studentId)).status;
    const ids = door.readStudents(classId, 'lastName').map(({ id }) => id);
    const [scored, late, first, second, unasked, commented] = ids;
    for (const id of ids) {
      door.setStatus(cell(id), null);
      door.clearScore(cell(id));
      door.setComment(cell(id), '');
    }
    door.setPoints(cell(scored), 3);
    door.setStatus(cell(late), 'late');
    door.setComment(cell(commented), 'See me.');
    const asked = [scored, late, first, second, commented];
    expect(door.hasMarkedBlanks(classId, assessmentId)).toBe(false);
    expect(door.markBlankCells(classId, assessmentId, asked, 'missing')).toBe(2);
    expect([scored, late, first, second, unasked].map(status)).toEqual([null, 'late', 'missing', 'missing', null]);
    expect(door.readMark(cell(commented))).toMatchObject({ status: null, comment: 'See me.' });
    expect(plain(door.undoLast(classId))).toEqual({ cell: null });
    expect([first, second].map(status)).toEqual([null, null]);
    // Done again on the same cells, where they are still blank, and on no other.
    door.setStatus(cell(second), 'late');
    expect(plain(door.redoLast(classId))).toEqual({ cell: null });
    expect([first, second, unasked].map(status)).toEqual(['missing', 'late', null]);
    door.undoLast(classId);
    door.setStatus(cell(second), null);

    door.markBlankCells(classId, assessmentId, asked, 'excused');
    const marked = door.lastChange(classId);
    door.setStatus(cell(first), 'late');
    expect(door.canUndo(marked)).toBe(false);
    expect(door.hasMarkedBlanks(classId, assessmentId)).toBe(true);
    door.unmarkBlankCells(classId, assessmentId);
    expect([first, second].map(status)).toEqual(['late', null]);
    expect(door.hasMarkedBlanks(classId, assessmentId)).toBe(false);
    expect(door.markBlankCells(classId, assessmentId, [scored], 'missing')).toBe(0);
  });

  it('marks a student’s row by what its cells hold, and puts each cell back as it was (Gradebook D12, Gradebook I6)', () => {
    const [studentId] = door.readStudents(classId, 'lastName').map(({ id }) => id);
    const work = door.readAssessments(classId).filter(({ scoring }) => scoring === 'points');
    const [blank, missing, late, scored, unasked, commented] = work.map(({ id }) => id);
    const cell = assessmentId => ({ classId, studentId, assessmentId });
    const status = assessmentId => door.readMark(cell(assessmentId)).status;
    const all = () => [blank, missing, late, scored, unasked].map(status);
    for (const { id } of work) {
      door.setStatus(cell(id), null);
      door.clearScore(cell(id));
      door.setComment(cell(id), '');
    }
    door.setStatus(cell(missing), 'missing');
    door.setStatus(cell(late), 'late');
    door.setPoints(cell(scored), 3);
    door.setComment(cell(commented), 'See me.');
    const asked = [blank, missing, late, scored, commented];
    const holding = (...kinds) => [...door.readRowCells(classId, studentId, asked, kinds)].sort();
    expect([holding('blank'), holding('missing'), holding('late'), holding('excused')]).toEqual([
      [blank],
      [missing],
      [late],
      [],
    ]);
    expect(holding('blank', 'missing')).toEqual([blank, missing].sort());

    expect(door.hasMarkedRow(classId, studentId)).toBe(false);
    expect(door.markRowCells(classId, studentId, asked, ['blank', 'missing'], 'excused')).toBe(2);
    expect(all()).toEqual(['excused', 'excused', 'late', null, null]);
    expect(door.readMark(cell(commented))).toMatchObject({ status: null, comment: 'See me.' });
    expect(plain(door.undoLast(classId))).toEqual({ cell: null });
    expect(all()).toEqual([null, 'missing', 'late', null, null]);
    expect(plain(door.redoLast(classId))).toEqual({ cell: null });
    expect(all()).toEqual(['excused', 'excused', 'late', null, null]);
    door.undoLast(classId);
    expect(door.hasMarkedRow(classId, studentId)).toBe(false);

    door.markRowCells(classId, studentId, asked, ['missing'], null);
    expect(status(missing)).toBe(null);
    door.markRowCells(classId, studentId, asked, ['blank'], 'missing');
    door.setStatus(cell(blank), 'late');
    expect(door.canUndo(door.lastChange(classId))).toBe(false);
    door.unmarkRowCells(classId, studentId);
    expect([status(blank), status(missing)]).toEqual(['late', null]);
    expect(door.markRowCells(classId, studentId, [scored], ['blank'], 'missing')).toBe(0);
  });

  it('says on the card of a student what today’s card says, and hears of new missing work', () => {
    const [student] = door.readStudents(classId, 'lastName');
    const before = door.readStudentCard(classId, student.id);
    expect(before.grade.text).not.toBe('');
    expect(before.categories.reduce((sum, { share }) => sum + share, 0)).toBe(100);
    const work = door.readAssessments(classId).map(({ id }) => id);
    const count = card => card.missing.length + card.more;
    const marked = door.markRowCells(classId, student.id, work, ['blank'], 'missing');
    const after = door.readStudentCard(classId, student.id);
    expect(marked).toBeGreaterThan(0);
    expect(count(after)).toBeGreaterThan(count(before));
    expect(after.missing.length).toBeLessThanOrEqual(5);
  });

  it('says what a student’s printed report says, and says it again once a mark changes', () => {
    const [student] = door.readStudents(classId, 'lastName');
    const read = () => plain(door.readReportCard(classId, student.id, 3));
    const missing = ({ card }) => card.work.filter(({ status }) => status === 'missing').length;
    const before = read();
    expect(before.state).toBe('here');
    expect(before.card.courseGrade).not.toBe('');
    const work = door.readAssessments(classId).map(({ id }) => id);
    const marked = door.markRowCells(classId, student.id, work, ['blank'], 'missing');
    expect(missing(read())).toBeGreaterThan(missing(before));
    expect(missing(read()) - missing(before)).toBeLessThanOrEqual(marked);
  });

  it('returns the drafts of the students asked about, and takes the grades back', () => {
    const ids = door.readStudents(classId, 'lastName').map(({ id }) => id);
    const work = door.readAssessments(classId).map(({ id }) => id);
    const { toReturn } = door.readWaiting(classId, ids, work);
    const [assessmentId] = toReturn.assessments;
    const waiting = () => door.readToReturn(classId, assessmentId, ids);
    const { students, who } = waiting();
    expect(who).toContain('can’t see');
    expect(door.returnGrades(classId, assessmentId, students)).toBe(true);
    expect(waiting()).toBe(null);
    expect(door.returnGrades(classId, assessmentId, students)).toBe(false);
    const [first] = students;
    const returned = door.readReturned(classId, assessmentId, [first]);
    expect(returned.students).toEqual([first]);
    expect(returned.names).toHaveLength(1);
    door.takeBackGrades(classId, assessmentId, [first]);
    expect(waiting().students).toContain(first);
    expect(door.readReturned(classId, assessmentId, [first]).students).toEqual([]);
  });

  it('takes one student’s grade back only when it is not kept, and at once when the teacher leaves', () => {
    const ids = door.readStudents(classId, 'lastName').map(({ id }) => id);
    const work = door.readAssessments(classId).map(({ id }) => id);
    const [assessmentId] = door.readWaiting(classId, ids, work).toReturn.assessments;
    const { students } = door.readToReturn(classId, assessmentId, ids);
    const [first, second] = students;
    door.returnGrades(classId, assessmentId, students);
    const returned = id => door.readReturned(classId, assessmentId, [id]).students.length === 1;
    const isDraft = id => door.readToReturn(classId, assessmentId, ids)?.students.includes(id) ?? false;

    door.takeBackSoon(classId, assessmentId, first);
    expect(door.isTakingBack(classId, assessmentId, first)).toBe(true);
    expect(returned(first)).toBe(false); // on its way: not offered twice
    expect(isDraft(first)).toBe(false);
    door.keepReturned();
    expect(returned(first)).toBe(true);
    door.takeBackNow(); // nothing is on its way
    expect(returned(first)).toBe(true);

    door.takeBackSoon(classId, assessmentId, first);
    door.takeBackSoon(classId, assessmentId, second);
    expect(isDraft(first)).toBe(true); // the second sent the first
    expect(isDraft(second)).toBe(false);
    door.takeBackNow();
    expect(isDraft(second)).toBe(true);
    expect(door.isTakingBack(classId, assessmentId, second)).toBe(false);
  });

  it('marks work Complete or Incomplete, and shows points with their percent', () => {
    const done = on(a => a.scoring === 'complete');
    door.setStatus(done, null);
    door.typeComplete(done, false);
    expect(door.readMark(done).complete).toBe(false);
    door.typeComplete(done, null);
    expect(door.hasScore(done)).toBe(false);
    const cell = on(a => a.scoring === 'points' && a.outOf === 10);
    door.setStatus(cell, null);
    door.typePoints(cell, 8.5);
    const shown = { points: '8.5', outOf: '10', percent: '85.0%', bonus: false };
    expect(plain(door.readPointsShown(classId, cell.studentId, cell.assessmentId))).toEqual(shown);
    expect(plain(door.pointsTyped(cell, '12'))).toMatchObject({ percent: '120.0%', bonus: true });
    expect(door.pointsTyped(cell, '')).toBe(null);
  });

  it('gives each assessment its columns: competencies, criteria, or the one score it has', () => {
    const all = door.readAssessments(classId);
    const work = [all.find(a => a.onRubric), all.find(a => a.scoring === 'points' && a.competencyIds.length > 0)];
    const columns = (rubrics, only = []) =>
      door.readColumns(
        classId,
        work.map(a => a.id),
        rubrics,
        only,
      );
    const [criteria, points] = columns('criteria');
    expect(criteria.map(({ takes, isCode }) => [takes, isCode])).toEqual(criteria.map(() => ['row', false]));
    expect(criteria.map(({ rowId }) => rowId)).toEqual(work[0].rows.map(({ id }) => id));
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ takes: 'piece', isCode: true });
    const [competencies] = columns('competencies');
    expect(competencies.every(({ takes, isCode, about }) => takes === 'nothing' && isCode && about)).toBe(true);
    const only = columns('competencies', [competencies[0].rowId])[0];
    expect(only.length).toBeGreaterThan(0);
    expect(columns('competencies', ['no-such-competency'])).toEqual([[], []]);
    // Remembered for each class.
    expect(door.readRubricColumns(classId)).toBe('criteria');
    door.setRubricColumns(classId, 'competencies');
    expect(door.readRubricColumns(classId)).toBe('competencies');
  });

  it('averages one competency over the class', () => {
    const cell = on(a => a.scoring === 'levels' && !a.onRubric);
    const row = door.readAssessments(classId).find(a => a.id === cell.assessmentId).rows[0].id;
    for (const { id } of door.readStudents(classId, 'lastName')) {
      door.setStatus({ ...cell, studentId: id }, null);
      door.typeRowLevel({ ...cell, studentId: id }, row, 3);
    }
    expect(door.readRowAverage(classId, cell.assessmentId, row)).toMatchObject({ level: 3 });
    expect(door.readRowAverage(classId, cell.assessmentId, row).text).toContain('3.0');
  });

  it('says why points can not be saved', () => {
    const cell = on(a => a.scoring === 'points' && a.outOf === 10);
    expect(door.pointsProblem(cell, 20)).toBe('');
    expect(door.pointsProblem(cell, 21)).toContain('extra credit stops at 20');
    expect(door.pointsProblem(cell, -1)).toContain('below 0');
  });

  it('counts the work waiting, over the students and assessments shown', () => {
    const students = door.readStudents(classId, 'lastName').map(({ id }) => id);
    const work = door.readAssessments(classId).map(({ id }) => id);
    const { toGrade, toReturn, questions } = plain(door.readWaiting(classId, students, work));
    for (const count of [toGrade, toReturn, questions]) expect(count.total).toBeGreaterThan(0);
    // A quiz with answers to grade counts, though it takes no other work.
    expect(toGrade.assessments.some(id => id.startsWith('sci8-quiz-'))).toBe(true);
    const [studentId, assessmentId] = [toGrade.students[0], toGrade.assessments[0]];
    const alone = plain(door.readWaiting(classId, [studentId], work));
    expect(alone.toGrade.students).toEqual([studentId]);
    const waits = work.some(id => door.readCellWaiting(classId, studentId, id).toGrade);
    expect([waits, Boolean(assessmentId)]).toEqual([true, true]);
  });

  it('keeps how the teacher set the grid', () => {
    const was = door.readNewestFirst();
    door.setNewestFirst(!was);
    expect(door.readNewestFirst()).toBe(!was);
  });
});

describe('observations and flags', () => {
  const STARTERS = [
    { id: 'f1000000-0000-4000-8000-000000000001', body: 'Asked for help', default_sentiment: 'growth', use_count: 3 },
    {
      id: 'f1000000-0000-4000-8000-000000000002',
      body: 'Helped a classmate',
      default_sentiment: 'strength',
      default_context_type: 'small-group',
      default_dims: ['collaboration', 'cc:COL'],
      use_count: 4,
    },
  ];
  let host, door, rules, classId, studentId, blank;

  beforeEach(async () => {
    host = serverWith({ ...syntheticClass(), observation_templates: STARTERS });
    const ctx = await run({ host });
    [door, rules] = [ctx.FullVisionDoor, ctx.FullVisionRules];
    classId = await door.openFullVision();
    studentId = door.readStudents(classId, 'lastName')[0].id;
    blank = {
      studentId,
      text: 'Led the debate',
      type: null,
      context: null,
      tagIds: [],
      assessmentId: null,
      mapLineId: null,
      starterId: null,
    };
  });
  const sent = name => host.requests.filter(r => r.path.endsWith('/rpc/' + name)).map(r => r.body);
  const saved = () => until(() => door.readSaving().state === 'saved');
  const groups = () => door.readTags(classId).map(g => g.name);
  const isFlagged = () => door.readStudents(classId, 'lastName').find(s => s.id === studentId).flagged;

  it('lists the tags by group, the starters most used first, and the lines of the learning map', () => {
    expect(plain(groups())).toEqual(['Learning dispositions', 'Relational and identity', 'Core competencies']);
    expect(plain(door.readTags(classId)[0].tags[0])).toEqual({
      id: 'engagement',
      name: 'Engagement',
      colour: expect.stringMatching(/^#/),
    });
    expect(plain(door.readTags(classId)[2].tags[0])).toMatchObject({ id: 'cc:COM', name: 'Communicating' });

    const [first, second] = plain(door.readStarters());
    expect(first).toMatchObject({ text: 'Helped a classmate', type: 'strength', context: 'small-group' });
    expect(first.tags.map(t => t.name)).toEqual(['Collaboration', 'Collaborating']);
    expect(second).toMatchObject({ text: 'Asked for help', type: 'growth', context: null, tags: [] });

    const names = ['Significance', 'Evidence', 'Continuity and Change', 'Perspective'];
    expect(plain(door.readMap(classId))).toEqual(
      names.map(name => ({ name, lines: [{ id: expect.any(String), name }] })),
    );
  });

  it('sends a new observation once, with all that was said of it, and counts its starter', async () => {
    const piece = door.readAssessments(classId)[0];
    const line = door.readMap(classId)[1].lines[0];
    const starterId = STARTERS[0].id;
    const observation = {
      studentId,
      text: '  Asked for help early ',
      type: 'growth',
      context: 'independent',
      tagIds: ['engagement', 'cc:COM'],
      assessmentId: piece.id,
      mapLineId: line.id,
      starterId,
    };
    expect(door.readStarters()[0].id).not.toBe(starterId);
    expect(door.addObservation(classId, observation)).toBe('added');
    await saved();
    expect(sent('create_observation')).toEqual([
      expect.objectContaining({
        p_course_id: classId,
        p_enrollment_ids: [studentId],
        p_body: 'Asked for help early',
        p_sentiment: 'growth',
        p_context_type: 'independent',
        p_dims: ['engagement', 'cc:COM'],
        p_assessment_id: piece.id,
        p_tag_ids: [line.id],
        p_template_id: starterId,
        p_idempotency_key: expect.any(String),
      }),
    ]);
    expect(door.readStarters()[0].id).toBe(starterId); // now used as often as the other, and ahead of it in the list
  });

  it('says why an observation was not added, and sends nothing', async () => {
    const add = (change, on = classId) => door.addObservation(on, { ...blank, ...change });
    expect(add({}, 'other')).toBe('not allowed');
    expect(add({ studentId: 'nobody' })).toBe('not found');
    expect(add({ assessmentId: 'no-such-piece' })).toBe('not found');
    expect(add({ text: '  ' })).toBe('no words');
    await settle(50);
    expect(sent('create_observation')).toEqual([]);
  });

  it('adds a tag to the class once, and a starter that leaves the class’s own tags behind', async () => {
    const id = door.addTag(classId, ' Leadership ');
    expect(id).toBe('tag:Leadership');
    expect(door.addTag(classId, 'Leadership')).toBe(id);
    expect(door.addTag(classId, ' ')).toBe(null);
    expect(groups().at(-1)).toBe('Custom tags');
    expect(plain(door.readTags(classId).at(-1).tags)).toEqual([
      { id, name: 'Leadership', colour: expect.stringMatching(/^#/) },
    ]);

    const starter = { text: 'Took the lead', type: 'strength', context: 'discussion', tagIds: [id, 'respect'] };
    const starterId = door.addStarter(starter);
    const added = plain(door.readStarters().find(s => s.id === starterId));
    expect(added).toMatchObject({ text: 'Took the lead', type: 'strength', context: 'discussion' });
    expect(added.tags.map(t => t.id)).toEqual(['respect']);
    expect(door.addStarter({ ...starter, text: ' ' })).toBe(null);

    await saved();
    expect(sent('create_custom_tag')).toEqual([
      expect.objectContaining({ p_course_id: classId, p_label: 'Leadership' }),
    ]);
    expect(sent('upsert_observation_template')).toHaveLength(1);
  });

  const mine = () => plain(rules.readStartersPage(classId));

  it('lists the teacher’s starters in their own order, and moves, changes and deletes one', async () => {
    const texts = () => mine().starters.map(s => s.text);
    const [first, second] = STARTERS;
    expect(mine().starters).toMatchObject([
      { id: first.id, key: first.id, text: 'Asked for help', uses: 3 },
      { id: second.id, key: second.id, text: 'Helped a classmate', uses: 4 },
    ]);
    expect(door.moveStarter(second.id, -1)).toBe(true);
    expect(texts()).toEqual(['Helped a classmate', 'Asked for help']);
    const starter = { text: ' Asked twice ', type: 'note', context: null, tagIds: ['respect'] };
    expect(door.changeStarter(first.id, starter)).toBe(true);
    expect(door.removeStarter(second.id)).toBe(true);
    expect(texts()).toEqual(['Asked twice']);
    await saved();
    expect(sent('upsert_observation_template').at(-1)).toMatchObject({
      p_id: first.id,
      p_body: 'Asked twice',
      p_default_sentiment: 'note',
      p_default_dims: ['respect'],
    });
    expect(sent('delete_observation_template')).toEqual([expect.objectContaining({ p_id: second.id })]);

    door.removeStarter(first.id);
    expect(mine().suggested).toHaveLength(6);
    expect(door.addSuggestedStarters()).toBe(true);
    expect(texts()[0]).toBe('Strong collaboration with peers');
  });

  it('keeps a new starter’s row when the server names it, and changes it by the id it had', async () => {
    host.answers.upsert_observation_template = body => body.p_id ?? 'f1000000-0000-4000-8000-000000000003';
    const starter = { text: 'Kept trying', type: null, context: null, tagIds: [] };
    const id = door.addStarter(starter);
    const made = () => mine().starters.find(s => s.key === id);
    expect(made().id).toBe(id);
    await saved();
    expect(made().id).not.toBe(id);
    expect(door.changeStarter(id, { ...starter, text: 'Kept trying longer' })).toBe(true);
    expect(door.moveStarter(id, -1)).toBe(true);
    expect(made().text).toBe('Kept trying longer');
    expect(mine().starters[1].key).toBe(id);
    expect(door.removeStarter(id)).toBe(true);
    expect(made()).toBe(undefined);
  });

  /** The class again, on a server that keeps the starters: in their order, then by when they were made, as the live one. */
  async function openKept() {
    const rows = STARTERS.map((row, at) => ({ ...row, display_order: at, at }));
    const inOrder = () => [...rows].sort((a, b) => a.display_order - b.display_order || a.at - b.at);
    const server = serverWith(syntheticClass());
    const kept = { host: server, isDown: false, bodies: () => inOrder().map(({ body }) => body) };
    Object.assign(server.answers, {
      get_class_bundle: () => ({ ...syntheticClass(), observation_templates: inOrder() }),
      upsert_observation_template: ({ p_id, p_body, p_display_order }) => {
        const id = p_id ?? `f1000000-0000-4000-8000-00000000000${rows.length + 1}`;
        const row = rows.find(each => each.id === id) ?? { id, use_count: 0, at: rows.length };
        if (!rows.includes(row)) rows.push(row);
        Object.assign(row, { body: p_body, display_order: p_display_order });
        return id;
      },
    });
    const { request } = server;
    server.request = (json, done, file) => {
      if (!kept.isDown || !/get_class_bundle$/.test(JSON.parse(json).path)) return request(json, done, file);
      return setTimeout(() => done(500, '{"message":"down"}'), 0);
    };
    return kept;
  }
  const NEW = { text: 'Kept trying', type: null, context: null, tagIds: [] };

  it('keeps a starter added while the list is lost, sends it once, and replaces none of the server’s', async () => {
    const server = await openKept();
    server.isDown = true;
    const ctx = await run({ host: server.host });
    const page = async () => plain(await ctx.FullVisionRules.readStartersPage(classId));
    await ctx.FullVisionDoor.openFullVision();
    await settle(50);
    expect(await page()).toMatchObject({ starters: [], isLost: true, canAdd: false });
    // Save as Starter in an observation box can still add one. The page goes on saying that the list is lost.
    expect(ctx.FullVisionDoor.addStarter(NEW)).toEqual(expect.any(String));
    await until(() => server.bodies().length === 3);
    expect(await page()).toMatchObject({ starters: [{ text: NEW.text }], isLost: true, canAdd: false });

    server.isDown = false;
    ctx.FullVisionDoor.trySavingAgain();
    await until(() => plain(ctx.FullVisionRules.readStartersPage(classId)).starters.length === 3);
    expect(await page()).toMatchObject({ isLost: false, canAdd: true });
    const saves = server.host.requests.filter(({ path }) => /_observation_template$/.test(path));
    expect(saves.map(({ body }) => [body.p_id, body.p_body])).toEqual([[null, NEW.text]]);
    // A known fault of today's data layer: it lands second, not last. The two others keep their order.
    expect(server.bodies()).toEqual(['Asked for help', NEW.text, 'Helped a classmate']);
  });

  it('doesn’t take a class just made for word that there are none, when the list was lost', async () => {
    const server = await openKept();
    server.isDown = true;
    server.host.answers.create_course = () => 'f2000000-0000-4000-8000-000000000001';
    const ctx = await run({ host: server.host });
    const door = ctx.FullVisionDoor;
    await door.openFullVision();
    await settle(50);
    await door.openClass(ctx.createCourse({ name: 'Science 9' }).id);
    const page = () => plain(ctx.FullVisionRules.readStartersPage(door.openClassId()));
    const lost = { starters: [], suggested: [], isLost: true, canAdd: false };
    expect(door.readClassState(door.openClassId())).toBe('here');
    expect(page()).toMatchObject(lost);
    await until(() => door.openClassId().startsWith('f2'));
    expect(page()).toMatchObject(lost);

    server.isDown = false;
    door.trySavingAgain();
    await until(() => page().starters.length === 2);
    expect(page()).toMatchObject({ isLost: false, canAdd: true });
  });

  it('puts a new starter last when a later check of the list fails', async () => {
    const server = await openKept();
    const ctx = await run({ host: server.host });
    await ctx.FullVisionDoor.openFullVision();
    server.isDown = true;
    ctx.FullVisionDoor.trySavingAgain();
    await settle(100);
    expect(plain(ctx.FullVisionRules.readStartersPage(classId))).toMatchObject({ isLost: false, canAdd: true });
    ctx.FullVisionDoor.addStarter(NEW);
    await until(() => server.bodies().length === 3);
    expect(server.bodies()).toEqual(['Asked for help', 'Helped a classmate', NEW.text]);
  });

  it('flags a student and takes the flag off, and sends only a change', async () => {
    const patches = () => sent('update_enrollment').map(b => [b.p_id, b.p_patch]);
    door.setFlagged(classId, studentId, false);
    door.setFlagged(classId, 'nobody', true);
    await settle(50);
    expect(patches()).toEqual([]);
    expect(door.readStudents(classId, 'lastName').some(s => s.flagged)).toBe(false);

    door.setFlagged(classId, studentId, true);
    door.setFlagged(classId, studentId, true);
    expect(isFlagged()).toBe(true);
    await saved();
    expect(patches()).toEqual([[studentId, { is_flagged: true }]]);

    door.setFlagged(classId, studentId, false);
    expect(isFlagged()).toBe(false);
    await saved();
    expect(patches().at(-1)).toEqual([studentId, { is_flagged: false }]);
    expect(patches()).toHaveLength(2);
  });
});

describe('the student list beside every page', () => {
  it('shows the grade the class goes by, in the order and with what the teacher chose, and keeps both', async () => {
    const storage = new Map();
    const host = fakeHost();
    const door = (await run({ host, storage })).FullVisionDoor;
    const classId = await door.openDemo();
    expect(door.isDemo()).toBe(true);
    expect(door.readRosterOrder(classId)).toBe('lastName');
    expect(plain(door.readRosterShows(classId))).toEqual(['grade', 'none']);

    const students = door.readRoster(classId);
    expect(plain(students[0])).toMatchObject({ name: 'Cece Adeyemi', initials: 'CA', flagged: false });
    for (const { id } of students) {
      const [badge, ...others] = plain(door.readRosterBadges(classId, id));
      expect(others).toEqual([]);
      expect(badge.level).toBe(['IE', 'EMG', 'DEV', 'PRF', 'EXT'].indexOf(badge.text));
    }

    const each = () =>
      door.readRoster(classId).map(s => ({ student: s, badges: door.readRosterBadges(classId, s.id) }));
    expect(plain(door.readRosterRows(classId))).toEqual(plain(each()));

    let heard = 0;
    door.onChange(() => (heard += 1));
    door.setRosterOrder(classId, 'gradeLow');
    await settle();
    expect(heard).toBe(1);
    const levels = door.readRoster(classId).map(s => door.readRosterBadges(classId, s.id)[0].level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    door.setRosterShow(classId, 'none');
    expect(plain(door.readRosterBadges(classId, students[0].id))).toEqual([]);
    door.setRosterOpen(false);

    const again = (await run({ host, storage })).FullVisionDoor;
    await again.openFullVision();
    expect(again.readRosterOrder(classId)).toBe('gradeLow');
    expect(again.readRosterShow(classId)).toBe('none');
    expect(again.readRosterOpen()).toBe(false);
  });

  it('gives a letter class its percentage, and an unknown choice the usual one', async () => {
    const door = (await run({ host: serverWith(syntheticClass()) })).FullVisionDoor;
    const classId = await door.openFullVision();
    const { id } = door.readRoster(classId)[0];
    const words = show => {
      door.setRosterShow(classId, show);
      return door
        .readRosterBadges(classId, id)
        .map(b => b.text)
        .join('|');
    };
    expect(words('percent')).toMatch(/^\d+%$/);
    expect(words('grade')).toMatch(/^[A-F][+-−]?$/);
    expect(words('both')).toContain('%');
    expect(words('sideways')).toBe(words('both'));
    expect(door.isDemo()).toBe(false);
  });
});

describe('the work students sent', () => {
  /** A class that takes work, with one piece of it in, and a quiz. */
  function workServer() {
    const made = syntheticClass();
    Object.assign(made.gradebook.course, { student_page_enabled: true, return_grades: 'on_return', send_work: true });
    // Nobody has a score on the first piece.
    for (const rows of ['score_rows', 'tag_rows'])
      made.gradebook[rows] = made.gradebook[rows].filter(([, assessment]) => assessment !== 0);
    const [piece, quiz] = made.gradebook.assessments.map(({ id }) => id);
    const kinds = made.gradebook.assessments.map(({ id }) => ({
      id,
      students_send: id === quiz ? 'nothing' : 'photos',
    }));
    const [{ enrollment_id }] = made.gradebook.students;
    const sent = { id: 'sent-1', assessment_id: piece, enrollment_id, version: 1, state: 'sent', files: [] };
    const host = serverWith(made);
    return Object.assign(host, {
      parts: {
        list_course_submissions_since: () => ({
          course: { send_work: true },
          assessments: kinds,
          submissions: [{ ...sent, sent_at: new Date().toISOString() }],
          uploads: [],
        }),
        list_course_feedback: () => ({ markup: [], reflections: [] }),
        list_course_grade_returns: () => ({}),
        list_quiz: ({ p_assessment_id: id }) => ({ quiz: id === quiz ? {} : null, questions: [] }),
        list_quiz_tries: () => ({ students: [] }),
      },
      asked: name => host.requests.filter(({ path }) => path.endsWith('/' + name)).length,
    });
  }
  async function openOn(host, storage) {
    const ctx = await run({ host, storage });
    const door = ctx.FullVisionDoor;
    const classId = await door.openFullVision();
    const look = async () => {
      await door.lookForWork(classId);
      return [door.readWorkLoad(classId), door.readWorkSummary(classId)?.toGrade];
    };
    return { ctx, door, classId, look, setOnline: ctx.FullVisionTeacher.setOnline };
  }

  it.each(Object.keys(workServer().parts))('is ready only once %s has come, and stays so', async part => {
    const host = workServer();
    Object.assign(host.answers, host.parts, { [part]: () => null });
    const { door, classId, look } = await openOn(host);
    expect(door.readWorkLoad(classId)).toBe('reading');
    // Without some quiz answers there is still a count, of the rest.
    expect(await look()).toEqual(part.includes('quiz') ? ['partial', 1] : ['failed', expect.anything()]);
    Object.assign(host.answers, host.parts);
    expect(await look()).toEqual(['ready', 1]);
    host.online = false;
    expect(await look()).toEqual(['ready', 1]);
  });

  it.each([
    ['ready', 'has no quizzes', 404, 'PGRST202'],
    ['partial', 'can’t say if it has', 500, 'XX000'],
  ])('is %s when the server %s', async (load, _why, status, code) => {
    const host = workServer();
    Object.assign(host.answers, host.parts);
    const { request } = host;
    host.request = (json, done, file) =>
      json.includes('/rpc/list_quiz')
        ? setTimeout(() => done(status, JSON.stringify({ code })), 0)
        : request(json, done, file);
    const { look } = await openOn(host);
    expect(await look()).toEqual([load, 1]);
  });

  it('asks for each quiz once, however many look at the same time', async () => {
    const host = workServer();
    Object.assign(host.answers, host.parts);
    const { look } = await openOn(host);
    expect(await Promise.all([look(), look()])).toEqual([
      ['ready', 1],
      ['ready', 1],
    ]);
    await settle(50);
    // Whether the server keeps quizzes at all, then the one piece that may have one.
    expect([host.asked('list_quiz'), host.asked('list_quiz_tries')]).toEqual([2, 1]);
  });

  it('asks again about a piece marked “no quiz” a while ago, before it says all is caught up', async () => {
    const [host, storage] = [workServer(), new Map()];
    Object.assign(host.answers, host.parts, { list_quiz: () => ({ quiz: null, questions: [] }) });
    const { classId, look } = await openOn(host, storage);
    expect(await look()).toEqual(['ready', 1]);
    expect(host.asked('list_quiz_tries')).toBe(0);
    // Another device gives it a quiz. This one asks after three minutes, and not before.
    Object.assign(host.answers, host.parts);
    const key = `fv-quiz-seen-${classId}`;
    const [[id]] = Object.entries(JSON.parse(storage.get(key)));
    for (const [age, asked] of [
      [170_000, 0],
      [190_000, 1],
    ]) {
      storage.set(key, JSON.stringify({ [id]: [0, Date.now() - age] }));
      expect(await (await openOn(host, storage)).look()).toEqual(['ready', 1]);
      expect(host.asked('list_quiz_tries')).toBe(asked);
    }
  });

  it('is off, not failed, for a class that takes no work, and ready once it does', async () => {
    const host = workServer();
    const { list_course_submissions_since: work } = host.parts;
    Object.assign(host.answers, host.parts, {
      list_course_submissions_since: () => ({ ...work(), course: { send_work: false } }),
    });
    const { look } = await openOn(host);
    expect(await look()).toEqual(['off', undefined]);
  });

  it('says nothing of a class whose Send Work goes off while its quizzes are read', async () => {
    const host = workServer();
    const { list_course_submissions_since: work } = host.parts;
    Object.assign(host.answers, host.parts);
    const { ctx, door, classId, look } = await openOn(host);
    const { request } = host;
    const waiting = [];
    host.request = (json, done, file) =>
      json.includes('/rpc/list_quiz') ? waiting.push([json, done, file]) : request(json, done, file);
    const looked = look();
    await vi.waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    host.answers.list_course_submissions_since = () => ({ ...work(), course: { send_work: false } });
    await ctx.refreshStudentWork(classId, { force: true });
    host.request = request;
    for (const each of waiting) request(...each);
    await looked;
    expect(door.readWorkSummary(classId)).toBe(null);
  });

  /** Send Work off, and 23 more pieces that may be quizzes: more than are asked about in a minute. */
  function manyPieces() {
    const made = workServer();
    const { list_course_submissions_since: work } = made.parts;
    const { gradebook } = made.answers.get_class_bundle();
    const [, quiz] = gradebook.assessments;
    const more = Array.from({ length: 23 }, (_, i) => ({
      ...quiz,
      id: `0000000${i % 10}-0000-4000-8000-0000000000${10 + i}`,
      date_assigned: '2027-01-01',
    }));
    gradebook.assessments.push(...more);
    Object.assign(made.answers, made.parts, {
      list_course_submissions_since: () => {
        const sent = work();
        const kinds = more.map(({ id }) => ({ id, students_send: 'nothing' }));
        return { ...sent, assessments: [...sent.assessments, ...kinds], course: { send_work: false } };
      },
    });
    return Object.assign(made, { course: gradebook.course });
  }

  it('asks about each piece once where the device has no room to keep the answers', async () => {
    const [host, storage] = [manyPieces(), new Map()];
    const keep = storage.set.bind(storage);
    storage.set = (key, value) => {
      if (key.startsWith('fv-quiz-seen-')) throw new DOMException('full', 'QuotaExceededError');
      return keep(key, value);
    };
    const { ctx, look } = await openOn(host, storage);
    expect((await look())[0]).toBe('more');
    // Whether the server keeps quizzes at all, then 20 pieces.
    expect(host.asked('list_quiz')).toBe(21);
    const clock = runInContext('Date', ctx);
    const { now } = clock;
    clock.now = () => now() + 61_000;
    expect((await look())[0]).toBe('off');
    expect([host.asked('list_quiz'), host.asked('list_quiz_tries')]).toEqual([25, 1]);
    // Later only the quiz is read again, however often it is called.
    clock.now = () => now() + 200_000;
    for (let i = 0; i < 3; i++) await look();
    await settle(50);
    expect([host.asked('list_quiz'), host.asked('list_quiz_tries')]).toEqual([26, 2]);
  });

  it('asks about no more than 20 pieces when the Student Page is turned on during the visit', async () => {
    const host = manyPieces();
    host.course.student_page_enabled = false;
    const { ctx, door, classId, look } = await openOn(host);
    expect((await look())[0]).toBe('off');
    expect(host.asked('list_quiz')).toBe(0);
    host.course.student_page_enabled = true;
    expect(await ctx.saveReturnSettings(classId, { student_page_enabled: true })).toMatchObject({ ok: true });
    for (let i = 0; i < 2; i++) {
      await look();
      await settle(100); // for all it asks to be answered
    }
    expect([door.readWorkLoad(classId), host.asked('list_quiz')]).toEqual(['more', 21]);
  });

  it('looks again by itself once the server gives the work again, slower each time it refuses', async () => {
    const host = workServer();
    Object.assign(host.answers, host.parts, { list_course_submissions_since: () => null });
    const { ctx, door, classId, look } = await openOn(host);
    // The waits of the work alone, let go by hand: a class is asked for at the same pace.
    const waits = [];
    const { setTimeout: later } = ctx;
    ctx.setTimeout = (run, ms, ...rest) =>
      ms >= 15_000 && new Error().stack.includes('askLater') ? waits.push({ run, ms }) : later(run, ms, ...rest);
    expect((await look())[0]).toBe('failed');
    const said = [];
    door.onChange(() => said.push(door.readWorkLoad(classId)));
    const paces = [];
    for (let i = 0; i < 5; i++) {
      await until(() => waits.length === 1);
      const asked = host.asked('list_course_submissions_since');
      const [{ run, ms }] = waits.splice(0);
      paces.push(ms / 1000);
      // The last time it is allowed again. Nothing else changes, and nobody presses Try Again.
      if (i === 4) Object.assign(host.answers, host.parts);
      run();
      await until(() => host.asked('list_course_submissions_since') === asked + 1);
    }
    expect(paces).toEqual([15, 30, 60, 120, 120]);
    await until(() => door.readWorkLoad(classId) === 'ready');
    // The page never went back to “loading” meanwhile, which would take Try Again from under the teacher.
    expect(said).not.toContain('reading');
    await settle(50);
    expect(waits).toEqual([]);
  });

  it('is ready though the class is read again during the look, which puts the returned grades away', async () => {
    const host = workServer();
    Object.assign(host.answers, host.parts);
    const { ctx, door, classId } = await openOn(host);
    const { request } = host;
    const waiting = [];
    host.request = (json, done, file) =>
      json.includes('/rpc/list_quiz') ? waiting.push([json, done, file]) : request(json, done, file);
    const said = [];
    door.onChange(() => said.push(door.readWorkLoad(classId)));
    const looked = door.lookForWork(classId);
    await until(() => waiting.length > 0 && ctx._gradeReturnsLoaded(classId));
    // The class's new scores have come, and their returned grades have not.
    ctx._gradeScoresLoaded(classId);
    host.request = request;
    for (const each of waiting) request(...each);
    await looked;
    expect(said).not.toContain('failed');
    expect(door.readWorkLoad(classId)).toBe('ready');
  });

  it('is not ready opened offline, where nothing is asked for, and is once the internet is back', async () => {
    const [host, storage] = [workServer(), new Map()];
    Object.assign(host.answers, host.parts);
    await openOn(host, storage);
    host.online = false;
    const { door, look, setOnline } = await openOn(host, storage);
    expect(door.canLook()).toBe(false);
    expect((await look())[0]).toBe('failed');
    host.online = true;
    setOnline(true);
    await settle(100); // for the sign-in to be checked again
    expect(door.canLook()).toBe(true);
    expect(await look()).toEqual(['ready', 1]);
  });

  it('gives the class’s grade with its word, and what is Missing and Late', async () => {
    const { FullVisionDoor: door } = await run({ host: serverWith(syntheticClass()) });
    const classId = await door.openFullVision();
    const { word, ...shown } = door.readClassGrade(classId);
    expect([plain(shown), word]).toEqual([plain(door.readClassOverall(classId)), '']);
    expect(door.readWorkSummary(classId)).toBe(null);
    const [{ id: studentId }] = door.readStudents(classId, 'lastName');
    const [{ id: assessmentId }] = door.readAssessments(classId);
    door.setStatus({ classId, studentId, assessmentId }, 'late');
    const { late } = door.readMissingLate(classId);
    door.setStatus({ classId, studentId, assessmentId }, null);
    expect(door.readMissingLate(classId).late).toBe(late - 1);
  });
});

it('gives the Mac a student’s own pages and writing, and the pages on either side', async () => {
  const { FullVisionDoor: door, FullVisionRules: rules, ...ctx } = await run({ host: fakeHost() });
  const classId = await door.openDemo();
  ctx.setStudentPageSwitch(classId, true, 'on_return');
  door.lookForHandIns(classId);
  const at = (lastName, assessmentId) => {
    const { id } = door.readStudents(classId, 'lastName').find(each => each.lastName === lastName);
    return { classId, assessmentId, studentId: id };
  };
  const shownFor = cell => plain(rules.readGrader({ ...cell, order: [], byGroup: false, opened: null })).work;

  const noor = at('Al-Rashid', 'sci8a1');
  const [page] = shownFor(noor).pages;
  const address = await door.openPicture(noor, page.id, 'page');
  expect(address).toMatch(/^\/assets\/sample-work\/.+\.jpg$/);
  door.letGo(address);
  // The student before Noor, by last name.
  const cece = at('Adeyemi', 'sci8a1');
  expect(plain(rules.nearPages({ ...noor, order: [], byGroup: false, opened: null }))).toContainEqual({
    cell: cece,
    id: shownFor(cece).pages[0].id,
  });

  const fatima = at('Hassan', 'sci8a4');
  const [writing] = shownFor(fatima).writings;
  expect(plain(await door.openWriting(fatima, writing.id)).blocks[0].lines[0].runs[0].text).not.toBe('');
  expect(await door.openWriting(noor, writing.id)).toBe(null);
});

/* Screens the door leaves out of the iPhone engine's list: the new apps draw their own. */
const SCREENS = ['shared/seg-glide.ts', 'shared/loading-screen.ts'];

it('starts the same data files as the iPhone app, in the same order', () => {
  const layer = readFileSync(new URL('../data-api/layer.ts', import.meta.url), 'utf8');
  const started = [...layer.matchAll(/^import '\.\.\/([^']+)';$/gm)].map(m => m[1]);
  expect(started).toEqual(packedFiles().filter(f => !SCREENS.includes(f)));
});

// These words go on printed rubrics, into a rubric made from a competency, and into a quiz question marked by level.
it("a competency's levels are said in its own words once they are asked for", async () => {
  const { FullVisionDoor: door } = await run({ host: fakeHost() });
  const classId = await door.openDemo();
  const { id } = door
    .readCompetencies(classId)
    .folders[0].competencies.find(({ name }) => name === 'Sustained Inquiry');
  const proficient = () => door.readLevelWords(classId, id).find(({ level }) => level === 3).words;
  const general = proficient();
  await door.loadLevelWords();
  expect(proficient()).toMatch(/curiosity/);
  expect(proficient()).not.toBe(general);
});
