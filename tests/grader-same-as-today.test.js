/**
 * The rebuilt Grader gives the marks today's gives. The same marks are given twice in Demo Mode, on work of every kind:
 * once by the calls today's Grader makes (teacher/assign-grader*.ts, assign-dibels.ts, assign-rubric-grading.ts), and
 * once by the new Grader's own rules (features/grader/model/act.ts). What is stored and every student's grade are the same.
 */
import { describe, expect, it } from 'vitest';
import { packDoorForMac } from '../scripts/build-door-pack.mjs';
import { fakeHost, runPack, serverWith, settle } from './helpers/teacher-pack.js';
import { syntheticClass } from './eval-fixture.js';

const plain = value => JSON.parse(JSON.stringify(value));

/** For the two tests that grade a whole class over again after every undo: 5 s on a Mac, and GitHub's shared machines
    have taken four times that. */
const LONG = 60_000;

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
  { id: 'made-left', title: 'Both Gone', rubricId: 'gone', tagIds: ['removed'] },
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
  it(
    'take back each of these saves whole, a group’s for every member, and do each again',
    async () => {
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
    },
    LONG,
  );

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

describe('Undo in a group', () => {
  const GROUP = ['blank', 'same', 'other', 'apart', 'missing', 'lined'];
  const RUBRIC_WORK = { title: 'Team Lab', rubricId: 'rub_sci8_lab' };
  const POINTS_WORK = { title: 'Team Quiz', scoreMode: 'points', maxPoints: 20 };

  /** A piece marked one by one, then made group work: a member with the group's grade, one with none, one with a grade of
      their own, one graded separately, one Missing, and one with their own line, or their own total. */
  function groupPiece({ ctx, cid }, id, work) {
    const { Grader } = ctx;
    const who = Object.fromEntries(['shown', ...GROUP].map((name, i) => [name, `st${i + 1}`]));
    const save = more =>
      ctx.saveAssessments(cid, [
        ...ctx.getAssessments(cid).filter(a => a.id !== id),
        { id, date: '2026-12-01', type: 'summative', tagIds: [], ...work, ...more },
      ]);
    save({});
    const give = (sid, n) =>
      work.rubricId ? Grader.setLevel(cid, sid, id, LAB, n) : Grader.setPoints(cid, sid, id, n * 4);
    for (const name of ['shown', 'same', 'lined']) {
      give(who[name], 2);
      Grader.setOverallComment(cid, who[name], id, 'Ours.');
      if (work.rubricId) Grader.setCriterionComment(cid, who[name], id, LAB, 'Work on the plan.');
    }
    give(who.other, 1);
    give(who.apart, 4);
    if (work.rubricId) Grader.setCriterionOwn(cid, who.lined, id, LAB, 'You led this.');
    else Grader.setPoints(cid, who.lined, id, 8, 10);
    Grader.setStatus(cid, who.missing, id, 'NS');
    save({ collaboration: 'group', groups: [Object.values(who)], gradedSeparately: [who.apart] });
    return who;
  }

  /** All that is kept of the piece, for everyone in the class. */
  function whole({ ctx, cid }, id) {
    const { gradedSeparately = [], groupGradeAside = {} } = ctx.getAssessments(cid).find(a => a.id === id);
    const says = ({ score, mod, note, critNote, critOwn, outOf }) => [
      score || 0,
      mod || 0,
      note,
      critNote,
      critOwn,
      outOf,
    ];
    const cells = ctx.getStudents(cid).map(({ id: sid }) => {
      const rows = (ctx.getScores(cid)[sid] || []).filter(entry => entry.assessmentId === id);
      const held = rows.map(entry => [entry.tagId, ...says(entry)]).filter(row => row.slice(1).some(Boolean));
      return [sid, held.sort(), ctx.getAssignmentStatus(cid, sid, id), [...ctx.getRubricCheckIds(cid, sid, id)].sort()];
    });
    return plain({ cells, gradedSeparately, aside: Object.keys(groupGradeAside) });
  }

  const change = ({ ctx, cid }, id, more) =>
    ctx.saveAssessments(
      cid,
      ctx.getAssessments(cid).map(a => (a.id === id ? { ...a, ...more } : a)),
    );

  const undoes = (at, id, press, what) => {
    const door = at.ctx.FullVisionDoor;
    const before = whole(at, id);
    press();
    const after = whole(at, id);
    expect(after, `${what} changes something`).not.toEqual(before);
    // One the save split off stays graded separately, as after today's ⌘Z.
    const back = { ...before, gradedSeparately: after.gradedSeparately };
    door.undoLast(at.cid);
    expect(whole(at, id), `${what}, undone`).toEqual(back);
    door.redoLast(at.cid);
    expect(whole(at, id), `${what}, done again`).toEqual(after);
    door.undoLast(at.cid);
    expect(whole(at, id), `${what}, undone again`).toEqual(back);
    change(at, id, { gradedSeparately: before.gradedSeparately });
  };

  it(
    'leaves every member’s marks exactly as they were, and one it split off graded separately',
    async () => {
      const at = await openIn('proficiency');
      const rules = at.ctx.FullVisionRules;
      const give = rebuilt(at);
      const lab = groupPiece(at, 'team-lab', RUBRIC_WORK);
      const quiz = groupPiece(at, 'team-quiz', POINTS_WORK);
      const box = at.ctx.getRubricById(at.cid, 'rub_sci8_lab').criteria[1].checks[0].id;
      const cell = (studentId, assessmentId) => ({ classId: at.cid, studentId, assessmentId });
      for (const name of ['shown', 'blank', 'same', 'other', 'apart', 'lined']) {
        const [sid, taker] = [lab[name], quiz[name]];
        undoes(at, 'team-lab', () => give.level(sid, 'team-lab', LAB, 3), `${name}: a level`);
        undoes(at, 'team-lab', () => give.tick(sid, 'team-lab', 'crit_sci8_lab_data', box, true), `${name}: a tick`);
        undoes(at, 'team-lab', () => give.comment(sid, 'team-lab', 'Better.'), `${name}: a comment`);
        undoes(at, 'team-quiz', () => give.points(taker, 'team-quiz', '7'), `${name}: points`);
        for (const [id, who] of [
          ['team-lab', sid],
          ['team-quiz', taker],
        ])
          for (const status of ['missing', 'excused', 'late'])
            undoes(at, id, () => rules.statusPicked(cell(who, id), status), `${name}: ${status} on ${id}`);
      }
      undoes(at, 'team-lab', () => rules.statusPicked(cell(lab.missing, 'team-lab'), 'missing'), 'Missing taken off');
    },
    LONG,
  );

  it('leaves alone a member graded separately since', async () => {
    const at = await openIn('proficiency');
    const who = groupPiece(at, 'team-lab', RUBRIC_WORK);
    rebuilt(at).level(who.shown, 'team-lab', LAB, 3);
    at.ctx.Grader.gradeSeparately(at.cid, 'team-lab', who.blank);
    at.ctx.Grader.setLevel(at.cid, who.blank, 'team-lab', LAB, 4);
    const level = sid =>
      at.ctx.getScores(at.cid)[sid].find(e => e.assessmentId === 'team-lab' && e.tagId === LAB).score;
    at.ctx.FullVisionDoor.undoLast(at.cid);
    expect([who.shown, who.same, who.blank, who.other].map(level)).toEqual([2, 2, 4, 1]);
  });

  it('is cleared again for all of them on Redo, but not over a newer mark any of them has', async () => {
    const at = await openIn('proficiency');
    const { ctx, cid } = at;
    const { FullVisionDoor: door, FullVisionRules: rules, Grader } = ctx;
    const DATA = 'crit_sci8_lab_data';
    const who = groupPiece(at, 'team-lab', RUBRIC_WORK);
    const cell = { classId: cid, studentId: who.shown, assessmentId: 'team-lab' };
    const marks = () =>
      [who.shown, who.blank, who.same].map(sid => {
        const { levels } = door.readMark({ ...cell, studentId: sid });
        return [LAB, DATA].map(row => levels[row]?.level ?? null);
      });
    const all = (...levels) => [levels, levels, levels];
    rules.levelPicked(cell, LAB, 3);
    door.clearScore(cell);
    door.undoLast(cid);
    expect(marks()).toEqual(all(3, null));
    expect(door.redoLast(cid)).not.toBe(null);
    expect(marks()).toEqual(all(null, null));
    door.undoLast(cid);
    Grader.setLevel(cid, who.same, 'team-lab', DATA, 4); // on another device
    expect(door.redoLast(cid)).toBe(null);
    expect(marks()).toEqual(all(3, 4));
  });

  it('gives one no longer Missing the grade the group has by then, and one with their own grade theirs', async () => {
    const at = await openIn('proficiency');
    const { ctx, cid } = at;
    const who = groupPiece(at, 'team-lab', RUBRIC_WORK);
    const level = sid =>
      ctx.FullVisionDoor.readMark({ classId: cid, studentId: sid, assessmentId: 'team-lab' }).levels[LAB]?.level;
    const missing = sid =>
      ctx.FullVisionRules.statusPicked({ classId: cid, studentId: sid, assessmentId: 'team-lab' }, 'missing');
    missing(who.same);
    ctx.Grader.setLevel(cid, who.shown, 'team-lab', LAB, 4); // on another device
    ctx.FullVisionDoor.undoLast(cid);
    expect([level(who.same), level(who.shown)]).toEqual([4, 4]);
    change(at, 'team-lab', { gradedSeparately: [who.apart] });
    missing(who.other);
    ctx.Grader.setLevel(cid, who.shown, 'team-lab', LAB, 3);
    ctx.FullVisionDoor.undoLast(cid);
    expect([level(who.other), level(who.shown)]).toEqual([1, 3]);
  });

  it('keeps the grade set aside when the last member is marked Missing, and drops it on Undo', async () => {
    const at = await openIn('proficiency');
    const rules = at.ctx.FullVisionRules;
    const who = groupPiece(at, 'team-lab', RUBRIC_WORK);
    const others = ['blank', 'same', 'other', 'lined'].map(name => who[name]);
    for (const sid of others) at.ctx.Grader.setStatus(at.cid, sid, 'team-lab', 'EXC');
    const last = { classId: at.cid, studentId: who.shown, assessmentId: 'team-lab' };
    undoes(at, 'team-lab', () => rules.statusPicked(last, 'missing'), 'the last member Missing');
  });
});

describe('Undo of a group’s comments, at the server', () => {
  it('sends them taken off a member who had none', async () => {
    const id = n => `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const [shown, blank, work, rubric, row] = [100, 101, 360, 800, 810].map(id);
    const { gradebook, ...rest } = syntheticClass();
    const piece = {
      ...gradebook.assessments[0],
      id: work,
      title: 'Lab',
      tag_ids: [],
      has_rubric: true,
      rubric_id: rubric,
    };
    const pair = { collab_mode: 'pairs', collab_config: { pairs: [[shown, blank]] } };
    const host = serverWith({
      ...rest,
      gradebook: { ...gradebook, assessments: [...gradebook.assessments, { ...piece, ...pair }] },
      rubrics: {
        rubrics: [{ id: rubric, name: 'Guide', style: 'standard' }],
        criteria: [{ id: row, rubric_id: rubric, name: 'Ideas', display_order: 0 }],
        criterion_tags: [],
        criterion_checks: [],
        rubric_tags: [],
      },
    });
    const { ctx } = await runPack({ pack: packDoorForMac, host });
    ctx.FullVisionTeacher.setOnline(true);
    const { FullVisionDoor: door, FullVisionRules: rules } = ctx;
    const cid = await door.openFullVision();
    ctx.Grader.gradeSeparately(cid, work, blank);
    const cell = { classId: cid, studentId: shown, assessmentId: work };
    rules.commentLeft(cell, 'Ours.');
    ctx.Grader.setCriterionComment(cid, shown, work, row, 'Work on the plan.');
    const pieces = ctx.getAssessments(cid).map(a => (a.id === work ? { ...a, gradedSeparately: [] } : a));
    ctx.saveAssessments(cid, pieces); // back with the group, with nothing copied yet
    const sent = async () => {
      for (let tries = 0; tries < 100 && door.readSaving().state !== 'saved'; tries++) await settle(10);
    };
    rules.levelPicked(cell, row, 3);
    await sent();
    door.undoLast(cid);
    await sent();
    const lastSent = (call, field) =>
      host.requests
        .filter(({ path, body }) => path.endsWith(`/${call}`) && body.p_enrollment_id === blank && field in body)
        .at(-1)?.body[field];
    expect(ctx.getScoreComment(cid, blank, work)).toBe('');
    expect(lastSent('save_score_comment', 'p_comment') || '').toBe('');
    expect(lastSent('upsert_rubric_score', 'p_comment')).toBe('');
    expect(host.requests.some(({ body }) => body?.p_enrollment_id === blank && body.p_comment === 'Ours.')).toBe(true);
  });
});

describe('Undo with something else changed since', () => {
  const cell = { studentId: 'st1', assessmentId: 'made-lab' };
  const [ROW_1, ROW_2] = [LAB, 'crit_sci8_lab_data'];
  async function open() {
    const { ctx, cid } = await openIn('proficiency');
    const made = {
      id: 'made-lab',
      title: 'New Lab',
      date: '2026-12-01',
      type: 'summative',
      tagIds: [],
      rubricId: 'rub_sci8_lab',
    };
    ctx.saveAssessments(cid, [...ctx.getAssessments(cid), made]);
    const boxes = ctx.getRubricById(cid, 'rub_sci8_lab').criteria[1].checks.map(check => check.id);
    return { ctx, boxes, door: ctx.FullVisionDoor, rules: ctx.FullVisionRules, at: { classId: cid, ...cell } };
  }

  it('leaves the boxes ticked and unticked on another row', async () => {
    const { ctx, boxes, door, rules, at } = await open();
    rules.boxTicked(at, ROW_2, boxes[0], true);
    rules.levelPicked(at, ROW_1, 3);
    const { change } = rules.levelPicked(at, ROW_1, 3);
    rules.boxTicked(at, ROW_2, boxes[0], false);
    ctx.Grader.setTick(at.classId, 'st1', 'made-lab', boxes[1], true); // in another tab
    door.undoChange(change);
    expect(ctx.getRubricCheckIds(at.classId, 'st1', 'made-lab')).toEqual([boxes[1]]);
    expect(door.readMark(at).levels[ROW_1]).toMatchObject({ level: 3 });
  });

  it('does not clear the work again over a box ticked since; a comment is put on again beside one', async () => {
    const { ctx, boxes, door, rules, at } = await open();
    const tickElsewhere = box => ctx.Grader.setTick(at.classId, 'st1', 'made-lab', box, true);
    const ticks = () => ctx.getRubricCheckIds(at.classId, 'st1', 'made-lab');
    rules.levelPicked(at, ROW_1, 3);
    door.clearScore(at);
    door.undoLast(at.classId);
    tickElsewhere(boxes[0]);
    expect(door.redoLast(at.classId)).toBe(null);
    expect([door.readMark(at).levels[ROW_1]?.level, ticks()]).toEqual([3, [boxes[0]]]);
    rules.commentLeft(at, 'Better.');
    door.undoLast(at.classId);
    tickElsewhere(boxes[1]);
    expect(door.redoLast(at.classId)).not.toBe(null);
    expect([ctx.getScoreComment(at.classId, 'st1', 'made-lab'), ticks().length]).toEqual(['Better.', 2]);
  });

  it('takes back nothing over a student’s own line, or their own total, added since', async () => {
    const { ctx, door, rules, at } = await open();
    rules.levelPicked(at, ROW_1, 3);
    ctx.Grader.setCriterionOwn(at.classId, 'st1', 'made-lab', ROW_1, 'You led this.');
    expect(door.undoLast(at.classId)).toBe(null);
    const quiz = { ...at, assessmentId: 'sci8q1' };
    rules.scoreLeft(quiz, '7');
    ctx.Grader.setPoints(at.classId, 'st1', 'sci8q1', 7, 8);
    expect(door.undoLast(at.classId)).toBe(null);
    expect(rules.readGrader({ ...quiz, order: [], byGroup: false }).score).toMatchObject({ text: '7', outOf: '8' });
  });
});

describe('A comment saved each time typing rests', () => {
  it('is one step to undo, until something else is saved or it is another student’s', async () => {
    const { ctx, cid } = await openIn('proficiency');
    const { FullVisionDoor: door, FullVisionRules: rules } = ctx;
    const cell = { classId: cid, studentId: 'st1', assessmentId: 'sci8a23' };
    const says = (text, at = cell) => rules.commentLeft(at, text);
    const comment = (at = cell) => door.readMark(at).comment;
    const other = { ...cell, studentId: 'st16' };
    says('Good');
    says('Good start.');
    says('Good start. Add dates.');
    door.undoLast(cid);
    expect(comment()).toBe('');
    door.redoLast(cid);
    expect(comment()).toBe('Good start. Add dates.');

    says('Good start.');
    says('Good.', other);
    says('Good start. Add names.');
    door.undoLast(cid);
    expect([comment(), comment(other)]).toEqual(['Good start.', 'Good.']);
    door.undoLast(cid);
    expect([comment(), comment(other)]).toEqual(['Good start.', '']);

    const complete = { ...cell, assessmentId: 'sci8a13' };
    rules.markPicked(complete, false);
    const marked = door.lastChange(cid);
    says('Typed, ');
    says('Good start.'); // and put back: no step, and the one before it is kept
    expect(door.lastChange(cid)).toBe(marked);
    says('Mine.');
    door.undoLast(cid);
    expect(door.lastChange(cid)).toBe(marked);

    says('Mine.');
    ctx.Grader.setOverallComment(cid, 'st1', 'sci8a23', 'From another tab.');
    says('From another tab. And mine.');
    door.undoLast(cid);
    expect(comment()).toBe('From another tab.');

    says('Late work.');
    ctx.Grader.setStatus(cid, 'st1', 'sci8a23', 'LATE'); // from another tab too
    says('Late work. Good.');
    door.undoLast(cid);
    expect(door.readMark(cell)).toMatchObject({ comment: 'Late work.', status: 'late' });
  });
});

describe('Undo in a page over another, from where it opened (U5)', () => {
  it('takes back and does again only what was done since, and a comment begun before keeps its first words', async () => {
    const { ctx, cid } = await openIn('proficiency');
    const { FullVisionDoor: door, FullVisionRules: rules } = ctx;
    const cell = { classId: cid, studentId: 'st1', assessmentId: 'sci8a23' };
    const late = { ...cell, studentId: 'st16' };
    const now = () => [door.readMark(late).status, door.readMark(cell).comment];
    rules.statusPicked(late, 'late');
    door.undoLast(cid);
    let since = door.beginUndo();
    expect(door.redoSince(cid, since)).toBe(null);
    door.redoLast(cid);
    rules.commentLeft(cell, 'First.');

    since = door.beginUndo();
    expect(door.canUndoSince(cid, since)).toBe(false);
    rules.commentLeft(cell, 'First. And second.');
    expect(door.canUndoSince(cid, since)).toBe(true);
    door.undoSince(cid, since);
    expect(now()).toEqual(['late', 'First.']);
    expect(door.undoSince(cid, since)).toBe(null);
    door.redoSince(cid, since);
    expect(now()).toEqual(['late', 'First. And second.']);
    // Closed: the page behind reaches it all.
    for (let i = 0; i < 3; i++) door.undoLast(cid);
    expect(now()).toEqual([null, '']);
  });
});

describe('What the Grader reads back', () => {
  /** The page for one student, and the rules' presses on it. */
  async function open(style, studentId) {
    const at = await openIn(style);
    const page = (assessmentId, sid = studentId) =>
      at.ctx.FullVisionRules.readGrader({ classId: at.cid, assessmentId, studentId: sid, order: [], byGroup: false });
    const chosen = shown => shown.cards.map(card => card.levels.find(level => level.isChosen)?.name ?? '');
    return { ...at, page, chosen, give: rebuilt(at), rules: at.ctx.FullVisionRules };
  }

  it('keeps a level on its own criterion, and grades from those scored, with nothing said of the blank ones (L4, L5)', async () => {
    const { ctx, cid, page, chosen, give } = await open('proficiency', 'st16');
    const rubric = ctx.getRubricById(cid, 'rub_sci8_research');
    const criteria = rubric.criteria.map(criterion => ({ ...criterion, tagIds: ['QAP'] })); // all on one competency
    ctx.saveRubrics(cid, [...ctx.getRubrics(cid).filter(each => each !== rubric), { ...rubric, criteria }]);
    expect(give.level('st16', 'sci8a23', criteria[1].id, 2)).toBe(null);
    expect(chosen(page('sci8a23'))).toEqual(['', 'Developing', '']);
    expect(page('sci8a23').grade.words).toBe('Developing (2.0)');
    expect(give.level('st16', 'sci8a23', criteria[2].id, 3)).toBe(null);
    expect(page('sci8a23').grade.words).toBe('Proficient (2.5)');
  });

  it('ticks a box and unticks it (L12)', async () => {
    const { page, give } = await open('proficiency', 'st16');
    const box = () => page('sci8a21').cards[0].levels[0].checks[0];
    expect(box().isTicked).toBe(false);
    give.tick('st16', 'sci8a21', LAB, box().id, true);
    expect(box().isTicked).toBe(true);
    give.tick('st16', 'sci8a21', LAB, box().id, false);
    expect(box().isTicked).toBe(false);
  });

  it('drops a competency the class no longer has, and has one Overall card when none is left (L24)', async () => {
    const { page, chosen, give } = await open('proficiency', 'st1');
    expect(page('made-left')).toMatchObject({ kind: 'competencies', cards: [{ rowId: 'overall', name: 'Overall' }] });
    give.level('st1', 'made-left', 'removed', 3);
    expect(chosen(page('made-left'))).toEqual(['']);
    give.level('st1', 'made-left', 'overall', 3);
    expect(chosen(page('made-left'))).toEqual(['Proficient']);
  });

  it('reads the Score box as typed, with its percent, out of the student’s own total (L36, L38, L41, L42)', async () => {
    const { ctx, cid, page, give } = await open('proficiency', 'st1');
    const typed = text => {
      const told = give.points('st1', 'sci8q1', text);
      return [page('sci8q1').score.text, page('sci8q1').score.percent, told];
    };
    expect(typed('7,256')).toEqual(['7.26', '73%', null]);
    expect(typed('12/20')).toEqual(['12', '120%', null]);
    expect(typed('about 5')).toEqual(['12', '120%', null]);
    ctx.Grader.setPoints(cid, 'st1', 'sci8q1', 6, 8);
    expect(page('sci8q1').score).toMatchObject({ text: '6', outOf: '8', percent: '75%', spoken: 'Score, out of 8' });
    expect(page('sci8q1').grade.words).toBe('6 of 8');
    expect(page('sci8q1', 'st2').score.outOf).toBe('10');
  });

  it('reads a score changed later somewhere else, and leaves it alone on Undo (L43, U4)', async () => {
    const { ctx, cid, page, give } = await open('proficiency', 'st1');
    give.points('st1', 'sci8q1', '4');
    const change = ctx.FullVisionDoor.lastChange(cid);
    ctx.Grader.setPoints(cid, 'st1', 'sci8q1', 9);
    expect(page('sci8q1')).toMatchObject({ score: { text: '9' }, grade: { words: '9 of 10' } });
    expect(ctx.FullVisionDoor.undoChange(change)).toBe(null);
    expect(page('sci8q1').score.text).toBe('9');
  });

  it('counts a benchmark toward no grade, and says nothing of a box left as it was (L45, L48)', async () => {
    const { ctx, cid, page, give } = await open('both', 'st1');
    const grade = () => plain(ctx.studentGradeSummary(cid, 'st1', null));
    const before = grade();
    give.reading('st1', 'made-reading', 'orfWrc', '98');
    expect(page('made-reading').benchmark.measures[0].boxes[0].text).toBe('98');
    expect(grade()).toEqual(before);
    give.status('st1', 'made-reading', 'NS');
    expect(give.reading('st1', 'made-reading', 'orfWrc', '98')).toBe(null);
    expect(give.reading('st1', 'made-reading', 'orfWrc', '99').words).toMatch(/^Not saved/);
  });

  it('stays on a pair when the one it was opened on keeps their own grade, as today’s page does (P1, P2)', async () => {
    const [sam, liam, piece] = ['st3', 'st4', 'sci8a5'];
    const given = [];
    for (const isRebuilt of [false, true]) {
      const at = await openIn('proficiency');
      const { ctx, cid } = at;
      const { FullVisionDoor: door, FullVisionRules: rules } = ctx;
      const scores = ctx.getScores(cid);
      ctx.saveScores(cid, { ...scores, [sam]: scores[sam].filter(each => each.assessmentId !== piece) });
      const paired = each => (each.id === piece ? { ...each, collaboration: 'pair', pairs: [[sam, liam]] } : each);
      ctx.saveAssessments(cid, ctx.getAssessments(cid).map(paired));
      const rows = ctx.getRubricById(cid, 'rub_sci8_research').criteria.map(({ id }) => id);
      const levels = sid =>
        rows.map(row => door.readMark({ classId: cid, studentId: sid, assessmentId: piece }).levels[row]?.level);
      const own = levels(liam);
      const place = rules.openOn(
        { classId: cid, assessmentId: piece, studentId: liam, order: [], byGroup: false, opened: null },
        liam,
      );
      // Today's page puts itself on the member the group's grade comes from, and stays there.
      const { source } = ctx.groupGradingUnits(
        cid,
        ctx.getAssessments(cid).find(each => each.id === piece),
        [sam, liam],
      )[0];
      for (const row of rows.slice(0, 2)) {
        const { cell } = rules.readGrader(place);
        (isRebuilt ? rebuilt(at) : todays(at)).level(isRebuilt ? cell.studentId : source, piece, row, 1);
      }
      expect(levels(sam).slice(0, 2)).toEqual([1, 1]);
      expect(levels(liam)).toEqual(own);
      expect(rules.readGrader(place)).toMatchObject({ bar: { name: 'Pair 1' }, endsOn: sam });
      given.push(plain([levels(sam), levels(liam)]));
      if (!isRebuilt) continue;
      door.undoLast(cid);
      door.undoLast(cid);
      expect(plain(rules.readGrader(place))).toMatchObject({ cell: { studentId: sam }, endsOn: sam });
    }
    expect(given[1]).toEqual(given[0]);
  });

  it('gives a group’s level, tick, points and comment to every member still with it (P2)', async () => {
    const { ctx, cid, page, chosen, give } = await open('proficiency', 'st16');
    const [pair] = ctx.getAssessments(cid).find(a => a.id === 'sci8a21').pairs;
    const pieces = ctx
      .getAssessments(cid)
      .map(a => (a.id === 'sci8q1' ? { ...a, collaboration: 'pair', pairs: [pair] } : a));
    ctx.saveAssessments(cid, pieces);
    const box = page('sci8a21').cards[0].levels[0].checks[0].id;
    give.tick('st16', 'sci8a21', LAB, box, true);
    give.level('st16', 'sci8a21', LAB, 3);
    give.comment('st16', 'sci8a21', 'Good teamwork.');
    give.points('st16', 'sci8q1', '7');
    for (const sid of pair) {
      const at = { classId: cid, studentId: sid };
      const { levels, comment } = ctx.FullVisionDoor.readMark({ ...at, assessmentId: 'sci8a21' });
      expect([levels[LAB].level, comment, ctx.getRubricCheckIds(cid, sid, 'sci8a21')]).toEqual([
        3,
        'Good teamwork.',
        [box],
      ]);
      expect(ctx.FullVisionDoor.readMark({ ...at, assessmentId: 'sci8q1' }).points).toBe(7);
    }
    expect(chosen(page('sci8a21', pair[1]))[0]).toBe('Proficient');
  });
});
