/**
 * The rebuilt Grader gives the marks today's gives. The same marks are given twice in Demo Mode, on work of every kind:
 * once by the calls today's Grader makes (teacher/assign-grader*.ts, assign-dibels.ts, assign-rubric-grading.ts), and
 * once by the new Grader's own rules (features/grader/model/act.ts). What is stored and every student's grade are the same.
 */
import { describe, expect, it } from 'vitest';
import { packDoorForMac } from '../scripts/build-door-pack.mjs';
import { fakeHost, runPack } from './helpers/teacher-pack.js';

const plain = value => JSON.parse(JSON.stringify(value));

const SIX = {
  id: 'six',
  name: 'Six-Point Guide',
  style: 'advanced',
  criteria: [
    {
      id: 'six-1',
      name: 'Ideas',
      levels: { 5: 'Clear.' },
      tagIds: [],
      checks: [{ id: 'k5', level: 5, label: 'Clear' }],
    },
    { id: 'six-2', name: 'Style', levels: {}, tagIds: [], checks: [] },
  ],
};
const PIECES = [
  { id: 'made-six', title: 'Essay', rubricId: 'six' },
  { id: 'made-overall', title: 'Not Linked' },
  { id: 'made-lost', title: 'Rubric Gone', rubricId: 'gone' },
  { id: 'made-reading', title: 'Benchmark', scoreMode: 'dibels', evidenceType: 'dibels' },
];

/** Demo Mode's class in this grading style, with work of the kinds it lacks. */
async function openIn(style) {
  const { ctx } = await runPack({ pack: packDoorForMac, host: fakeHost() });
  const cid = await ctx.FullVisionDoor.openDemo();
  ctx.updateCourse(cid, { gradingSystem: style });
  ctx.saveRubrics(cid, [...ctx.getRubrics(cid), { ...SIX, scale: ctx.RubricScale.BC_SIX }]);
  const tagIds = ctx.getAssessments(cid).find(a => a.id === 'sci8a2').tagIds;
  const made = PIECES.map(piece => ({ date: '2026-12-01', type: 'summative', tagIds: [], ...piece }));
  made[2].tagIds = tagIds;
  ctx.saveAssessments(cid, [...ctx.getAssessments(cid), ...made]);
  return { ctx, cid };
}

/** The calls today's Grader makes for each press. */
function todays({ ctx, cid }) {
  const { Grader, RubricScale, RubricChecks } = ctx;
  const rubricOf = aid => ctx.getRubricById(cid, ctx.getAssessments(cid).find(a => a.id === aid).rubricId);
  const entry = (sid, aid, row) =>
    (ctx.getScores(cid)[sid] || []).find(e => e.assessmentId === aid && e.tagId === row) || {};
  const columnAt = (sid, aid, row) =>
    RubricScale.fromStored(rubricOf(aid), entry(sid, aid, row).score, entry(sid, aid, row).mod);
  const give = (sid, aid, row, k) => {
    const to = RubricScale.toStored(rubricOf(aid), k) || { level: 0, mod: 0 };
    Grader.setLevel(cid, sid, aid, row, to.level, to.mod);
  };
  return {
    level: (sid, aid, row, k) => give(sid, aid, row, columnAt(sid, aid, row) === k ? 0 : k),
    sign(sid, aid, row, sign) {
      const { score, mod } = entry(sid, aid, row);
      const to = mod === sign ? 0 : sign;
      if (score && ctx.normalizeScoreMod(score, to) === to) Grader.setPlusMinus(cid, sid, aid, row, score, to);
    },
    tick(sid, aid, row, check, isOn) {
      const criterion = rubricOf(aid).criteria.find(c => c.id === row);
      const [now, before] = [columnAt(sid, aid, row), ctx.getRubricCheckIds(cid, sid, aid)];
      const next = RubricChecks.levelAfterTick(criterion, now, before, Grader.setTick(cid, sid, aid, check, isOn));
      if (next !== now) give(sid, aid, row, next);
    },
    points(sid, aid, text) {
      const was = ctx.getPointsScore(cid, sid, aid);
      const max =
        ctx.pointsPossibleFor(
          cid,
          sid,
          ctx.getAssessments(cid).find(a => a.id === aid),
        ) || 100;
      const points = ctx.parsePointsInput(text, max, was);
      if (points !== was) Grader.setPoints(cid, sid, aid, points);
    },
    mark: (sid, aid, mark) =>
      Grader.setMark(cid, sid, aid, ctx.getCompletionMark(cid, sid, aid) === mark ? null : mark),
    status(sid, aid, code) {
      Grader.setStatus(cid, sid, aid, ctx.getAssignmentStatus(cid, sid, aid) === code ? null : code);
    },
    comment: (sid, aid, text) => Grader.setOverallComment(cid, sid, aid, text.trim()),
    reading(sid, aid, field, text) {
      const n = Math.floor(Number(text.trim()));
      const value = text.trim() === '' || !(n >= 0) ? null : n;
      Grader.setDibels(cid, sid, aid, 'moy', { ...ctx.getDibelsScore(cid, sid, aid, 'moy'), [field]: value });
    },
  };
}

const STATUS = { NS: 'missing', EXC: 'excused', LATE: 'late' };

/** The same presses, on the new Grader. */
function rebuilt({ ctx, cid }) {
  const rules = ctx.FullVisionRules;
  const at = (studentId, assessmentId) => ({ classId: cid, studentId, assessmentId });
  return {
    level: (sid, aid, row, k) => rules.levelPicked(at(sid, aid), row, k),
    sign: (sid, aid, row, sign) => rules.plusMinusPicked(at(sid, aid), row, sign),
    tick: (sid, aid, row, check, isOn) => rules.boxTicked(at(sid, aid), row, check, isOn),
    points: (sid, aid, text) => rules.scoreLeft(at(sid, aid), text),
    mark: (sid, aid, mark) => rules.markPicked(at(sid, aid), mark === 'complete'),
    status: (sid, aid, code) => rules.statusPicked(at(sid, aid), STATUS[code]),
    comment: (sid, aid, text) => rules.commentLeft(at(sid, aid), text),
    reading: (sid, aid, field, text) => rules.numberLeft(at(sid, aid), 'moy', field, text),
  };
}

const LAB = 'crit_sci8_lab_inquiry';

/** Marks on every kind of work, with the cases the parity list names. */
function giveMarks({ ctx, cid }, give) {
  const rowsOf = aid =>
    ctx.scoreTagIds(
      ctx.getAssessments(cid).find(a => a.id === aid),
      cid,
    );
  const checks = (rubric, row, level) =>
    ctx.RubricChecks.checksAt(
      ctx.getRubricById(cid, rubric).criteria.find(c => c.id === row),
      level,
    ).map(c => c.id);

  const [first, second] = rowsOf('sci8a3'); // Standard
  give.level('st1', 'sci8a3', first, 2);
  give.sign('st1', 'sci8a3', first, 1);
  give.level('st1', 'sci8a3', second, 4);
  give.sign('st1', 'sci8a3', second, 1); // Extending takes no +
  give.level('st2', 'sci8a3', first, 3);
  give.sign('st2', 'sci8a3', first, -1);
  give.sign('st2', 'sci8a3', first, -1);
  give.level('st2', 'sci8a3', first, 1);
  give.comment('st1', 'sci8a3', '  Show your sources. ');

  for (const id of [...checks('rub_sci8_lab', LAB, 1), ...checks('rub_sci8_lab', LAB, 2)])
    // Advanced
    give.tick('st3', 'sci8a4', LAB, id, true);
  give.tick('st3', 'sci8a4', LAB, checks('rub_sci8_lab', LAB, 2)[0], false);
  give.level('st4', 'sci8a4', LAB, 4);
  give.tick('st4', 'sci8a4', LAB, checks('rub_sci8_lab', LAB, 1)[0], true); // a level picked by hand stays

  give.level('st5', 'sci8a18', rowsOf('sci8a18')[0], 3); // Single-point
  give.level('st5', 'sci8a2', rowsOf('sci8a2')[0], 3); // Competencies
  give.level('st6', 'made-overall', rowsOf('made-overall')[0], 2);
  give.level('st6', 'made-lost', rowsOf('made-lost')[0], 4); // its rubric can't be found
  give.sign('st6', 'made-lost', rowsOf('made-lost')[0], -1);

  give.level('st7', 'made-six', 'six-2', 6);
  give.level('st7', 'made-six', 'six-2', 2);
  give.sign('st7', 'made-six', 'six-1', 1);
  give.tick('st7', 'made-six', 'six-1', 'k5', true); // sets its own fifth level

  for (const [sid, text] of [
    ['st1', '7,256'],
    ['st2', '12/20'],
    ['st3', '0'],
    ['st4', ''],
    ['st5', '20'],
    ['st6', '99'],
    ['st7', 'x'],
    ['st8', '-1'],
  ])
    give.points(sid, 'sci8q1', text);

  give.mark('st1', 'sci8a13', 'incomplete');
  give.mark('st2', 'sci8a13', 'complete');
  give.mark('st3', 'sci8a13', 'complete');
  give.mark('st3', 'sci8a13', 'complete');

  give.status('st1', 'sci8a3', 'EXC'); // over a score
  give.status('st8', 'made-overall', 'NS'); // writes a 0
  give.comment('st9', 'made-overall', 'Not in.');
  give.status('st9', 'made-overall', 'NS'); // with a comment, writes none
  give.status('st10', 'sci8q1', 'LATE');
  give.status('st2', 'sci8q1', 'NS');
  give.level('st1', 'sci8a3', first, 4); // takes no score while it is Excused

  give.reading('st1', 'made-reading', 'orfWrc', '98.7');
  give.reading('st1', 'made-reading', 'orfErrors', '3');
  give.reading('st1', 'made-reading', 'mazeCorrect', '12');
  give.reading('st1', 'made-reading', 'mazeCorrect', 'none');

  const [ideas] = rowsOf('sci8a23'); // a group, and a pair on an Advanced rubric
  const [member] = ctx.getAssessments(cid).find(a => a.id === 'sci8a23').groups[0];
  give.level(member, 'sci8a23', ideas, 3);
  give.sign(member, 'sci8a23', ideas, 1);
  give.comment(member, 'sci8a23', 'Good teamwork.');
  for (const id of checks('rub_sci8_lab', LAB, 3)) give.tick('st16', 'sci8a21', LAB, id, true);
}

function stored({ ctx, cid }) {
  const entries = Object.entries(plain(ctx.getScores(cid))).map(([sid, list]) => [
    sid,
    list.map(({ id, created, ...entry }) => entry), // its own id, and the moment it was saved
  ]);
  return {
    scores: Object.fromEntries(entries),
    statuses: plain(ctx.getAssignmentStatuses(cid)),
    ticks: plain(ctx.getRubricChecks(cid)),
    readings: plain(ctx.getDibelsScores(cid)),
    grades: ctx.getStudents(cid).map(({ id }) => plain(ctx.studentGradeSummary(cid, id, null))),
  };
}

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it('stores what today’s Grader stores, and gives every student the same grade', async () => {
    const [today, rebuild] = [await openIn(style), await openIn(style)];
    const untouched = stored(today);
    expect(stored(rebuild)).toEqual(untouched);
    giveMarks(today, todays(today));
    giveMarks(rebuild, rebuilt(rebuild));
    const [then, now] = [stored(today), stored(rebuild)];
    for (const part of Object.keys(then)) expect(then[part], part).not.toEqual(untouched[part]);
    expect(now).toEqual(then);
  });
});

/** What a teacher can see of it: an entry left with no score and no words is the same as none. */
function seen(at) {
  const { scores, ...rest } = stored(at);
  const says = ({ score, note, reportNote, critNote }) => score || note || reportNote || critNote;
  const shown = Object.entries(scores).map(([sid, list]) => [
    sid,
    list
      .filter(entry => says(entry) || /sci8q|sci8a13/.test(entry.assessmentId))
      .map(({ assessmentId, tagId, score, mod, note }) => [assessmentId, tagId, score, mod || 0, note].join('|'))
      .sort(),
  ]);
  const ticks = Object.entries(rest.ticks).flatMap(([key, ids]) => (ids.length ? [[key, [...ids].sort()]] : []));
  return { ...rest, scores: Object.fromEntries(shown), ticks: Object.fromEntries(ticks) };
}

describe('Undo and Redo', () => {
  it('take back each of these saves whole, a group’s for every member, and do each again', async () => {
    const at = await openIn('both');
    const door = at.ctx.FullVisionDoor;
    let undone = 0;
    const each = Object.entries(rebuilt(at)).map(([name, press]) => [
      name,
      (...args) => {
        const before = seen(at);
        press(...args);
        const after = seen(at);
        if (JSON.stringify(after) === JSON.stringify(before)) return;
        undone += 1;
        const what = `${name} ${args.join(' ')}`;
        expect(door.undoLast(at.cid), what).not.toBe(null);
        expect(seen(at), `${what}, undone`).toEqual(before);
        expect(door.redoLast(at.cid), what).not.toBe(null);
        expect(seen(at), `${what}, done again`).toEqual(after);
      },
    ]);
    giveMarks(at, Object.fromEntries(each));
    expect(undone).toBeGreaterThan(40);
  });

  it('take the zeros Missing wrote off with it, and leave a cell alone that has changed since', async () => {
    const at = await openIn('proficiency');
    const { FullVisionDoor: door, FullVisionRules: rules } = at.ctx;
    const cell = { classId: at.cid, studentId: 'st8', assessmentId: 'made-overall' };
    const row = door.readAssessments(at.cid).find(({ id }) => id === cell.assessmentId).rows[0].id;
    const before = stored(at);
    rules.statusPicked(cell, 'missing');
    expect(stored(at).scores.st8).not.toEqual(before.scores.st8);
    door.undoLast(at.cid);
    expect(stored(at)).toEqual(before);

    rules.levelPicked(cell, row, 3);
    const { change } = rules.levelPicked(cell, row, 3); // clears it
    rules.levelPicked(cell, row, 2);
    expect(door.canUndo(change)).toBe(false);
    expect(door.undoChange(change)).toBe(null);
    expect(door.readMark(cell).levels[row]).toMatchObject({ level: 2 });
  });
});
