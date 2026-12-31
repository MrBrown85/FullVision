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
    note(sid, aid, row, text) {
      const onRubric = rubricOf(aid);
      const was = onRubric
        ? ctx.getRubricCriterionComment(cid, sid, aid, { id: row })
        : ctx.getTagComment(cid, sid, aid, row);
      const save = onRubric ? Grader.setCriterionComment : Grader.setCompetencyComment;
      if (text.trim() !== was) save(cid, sid, aid, row, text.trim());
    },
    beyond(sid, aid, row, text) {
      if (text.trim() !== ctx.getRubricCriterionBeyond(cid, sid, aid, { id: row }))
        Grader.setWentBeyond(cid, sid, aid, row, text.trim());
    },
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
    note: (sid, aid, row, text) => rules.rowCommentLeft(at(sid, aid), row, 'comment', text),
    beyond: (sid, aid, row, text) => rules.rowCommentLeft(at(sid, aid), row, 'wentBeyond', text),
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

  give.note('st10', 'sci8a3', second, ' Name the source.  '); // before a level (N4)
  give.level('st10', 'sci8a3', second, 2);
  give.level('st10', 'sci8a3', second, 2); // cleared: the comment stays
  give.note('st2', 'sci8a3', first, 'Use two sources.');
  give.level('st2', 'sci8a3', first, 3);
  give.note('st2', 'sci8a3', first, 'Use two sources. '); // as it was
  give.note('st2', 'sci8a3', first, 'Use three sources.');
  give.note('st4', 'sci8a3', first, 'Too short.');
  give.note('st4', 'sci8a3', first, ' '); // emptied

  for (const id of [...checks('rub_sci8_lab', LAB, 1), ...checks('rub_sci8_lab', LAB, 2)])
    // Advanced
    give.tick('st3', 'sci8a4', LAB, id, true);
  give.tick('st3', 'sci8a4', LAB, checks('rub_sci8_lab', LAB, 2)[0], false);
  give.level('st4', 'sci8a4', LAB, 4);
  give.tick('st4', 'sci8a4', LAB, checks('rub_sci8_lab', LAB, 1)[0], true); // a level picked by hand stays

  give.level('st5', 'sci8a18', rowsOf('sci8a18')[0], 3); // Single-point
  give.note('st5', 'sci8a18', rowsOf('sci8a18')[0], 'Add dates.');
  give.beyond('st5', 'sci8a18', rowsOf('sci8a18')[0], 'A second map.');
  give.beyond('st5', 'sci8a18', rowsOf('sci8a18')[1], 'With no level.');
  give.level('st5', 'sci8a2', rowsOf('sci8a2')[0], 3); // Competencies
  give.note('st5', 'sci8a2', rowsOf('sci8a2')[0], 'Clear reasons.');
  give.note('st6', 'sci8a2', rowsOf('sci8a2')[0], 'Not yet.');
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
  give.note(member, 'sci8a23', ideas, 'Share the work.');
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
  const words = ({ note, critNote, critBeyond, critOwn }) => [note, critNote, critBeyond, critOwn];
  const says = entry => entry.score || entry.reportNote || words(entry).some(Boolean);
  const shown = Object.entries(scores).map(([sid, list]) => [
    sid,
    list
      .filter(entry => says(entry) || /sci8q|sci8a13/.test(entry.assessmentId))
      .map(entry => [entry.assessmentId, entry.tagId, entry.score, entry.mod || 0, ...words(entry)].join('|'))
      .sort(),
  ]);
  const ticks = Object.entries(rest.ticks).flatMap(([key, ids]) => (ids.length ? [[key, [...ids].sort()]] : []));
  return { ...rest, scores: Object.fromEntries(shown), ticks: Object.fromEntries(ticks) };
}

/** Return, and Yes where it asks: these grade one criterion of a rubric that has more. */
function giveBack(rules, place) {
  const { question, ...done } = rules.returnChose(place, 'return');
  return question ? rules.returnAgreed(place, 'return') : done;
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

describe('A comment on a row', () => {
  it('is a change of its own: undoing it leaves the level, and undoing the level leaves it (N4)', async () => {
    const at = await openIn('proficiency');
    const { FullVisionDoor: door, FullVisionRules: rules } = at.ctx;
    const cell = { classId: at.cid, studentId: 'st1', assessmentId: 'sci8a18' };
    const row = door.readAssessments(at.cid).find(({ id }) => id === 'sci8a18').rows[0].id;
    const comment = (which, text) => rules.rowCommentLeft(cell, row, which, text);
    const now = () => {
      const { comments } = rules.readGrader({ ...cell, order: [], byGroup: false }).cards[0];
      return [door.readMark(cell).levels[row]?.level ?? 0, ...comments.map(({ text }) => text)];
    };
    const [level, , beyond] = now();
    const next = level === 3 ? 2 : 3;
    rules.levelPicked(cell, row, next);
    const picked = door.lastChange(at.cid);
    comment('comment', 'Add dates.');
    const commented = door.lastChange(at.cid);
    comment('wentBeyond', 'A second map.');
    comment('comment', 'Add two dates.');
    expect(door.undoChange(commented)).toBe(null); // there is a newer one
    door.undoLast(at.cid);
    door.undoLast(at.cid);
    expect(now()).toEqual([next, 'Add dates.', beyond]);
    door.redoLast(at.cid);
    expect(now()).toEqual([next, 'Add dates.', 'A second map.']);
    door.undoChange(picked);
    expect(now()).toEqual([level, 'Add dates.', 'A second map.']);
  });

  it('is refused under Missing, on a row that isn’t there, and where the work has only the Overall Comment', async () => {
    const at = await openIn('proficiency');
    const { FullVisionDoor: door, FullVisionRules: rules } = at.ctx;
    const says = (assessmentId, row, which = 'comment') =>
      rules.rowCommentLeft({ classId: at.cid, studentId: 'st9', assessmentId }, row, which, 'Add dates.')?.words;
    const [row] = door.readAssessments(at.cid).find(({ id }) => id === 'sci8a3').rows;
    const before = stored(at);
    for (const answer of [
      says('sci8a3', 'gone'),
      says('sci8a3', row.id, 'wentBeyond'), // only single-point has one
      says('made-overall', 'overall'),
      says('made-lost', door.readAssessments(at.cid).find(({ id }) => id === 'made-lost').rows[0].id),
    ])
      expect(answer).toBe('Not saved.');
    expect(stored(at)).toEqual(before);
    const cell = { classId: at.cid, studentId: 'st9', assessmentId: 'sci8a3' };
    rules.statusPicked(cell, 'missing');
    const missing = stored(at);
    expect(rules.rowCommentLeft(cell, row.id, 'comment', 'Late start.').words).toMatch(/^Not saved/);
    expect(stored(at)).toEqual(missing);
  });
});

describe('The Comment Bank', () => {
  const open = async () => {
    const at = await openIn('proficiency');
    const { ctx, cid } = at;
    const made = { date: '2026-11-02', type: 'summative', tagIds: [] };
    ctx.saveAssessments(cid, [
      ...ctx.getAssessments(cid),
      { id: 'made-lab', title: 'Lab', rubricId: 'rub_sci8_lab', ...made },
    ]);
    const cellOf = (studentId, assessmentId = 'made-lab') => ({ classId: cid, studentId, assessmentId });
    const kept = row => ctx.getRubricById(cid, 'rub_sci8_lab').criteria.find(({ id }) => id === row).comments;
    return { ...at, rules: ctx.FullVisionRules, cellOf, kept, give: todays(at) };
  };

  it('offers what the rubric keeps, counts who has each, and keeps a new one where today’s bank does (N15 N16 N20 N24)', async () => {
    const { ctx, cid, rules, cellOf, kept, give } = await open();
    const [first, second] = ctx.getStudents(cid);
    const named = '[Name], your safety steps were complete and you followed them without reminders.';
    const filled = ({ firstName, preferred }) => named.replace('[Name]', preferred || firstName);
    give.level(first.id, 'made-lab', LAB, 3);
    const texts = () => rules.bankAt(cellOf(first.id), LAB, '').offers.map(({ text }) => text);
    expect(texts()).toEqual([kept(LAB)[1].text, filled(first)]);
    give.note(second.id, 'made-lab', LAB, `${filled(second)} Test one more.`);
    expect(rules.bankAt(cellOf(first.id), LAB, '').offers[0]).toEqual({ text: filled(first), count: '1×' });

    expect(rules.bankAdded(cellOf(first.id), LAB, `${ctx.displayNameFirst(first)}, write the units.`)).toBe(null);
    expect(kept(LAB).at(-1)).toEqual({ level: 3, text: '[Name], write the units.' });
    for (let i = kept(LAB).length; i < 40; i += 1) rules.bankAdded(cellOf(first.id), LAB, `New words ${i}.`);
    expect(rules.bankAdded(cellOf(first.id), LAB, 'One too many.').words).toMatch(/^Not kept/);
    expect(kept(LAB)).toHaveLength(40);
  });

  it('says the latest comment on the criterion’s competencies from earlier work, and no other (N14)', async () => {
    const { ctx, cid, rules, cellOf, give } = await open();
    const lab = { rubricId: 'rub_sci8_lab', type: 'summative', tagIds: [] };
    const works = [
      { id: 'made-first', title: 'First', date: '2026-10-28', ...lab },
      { id: 'made-second', title: 'Second', date: '2026-10-30', ...lab },
      { id: 'made-later', title: 'Later', date: '2026-11-20', ...lab },
      { id: 'made-undated', title: 'Undated', date: '', ...lab },
    ];
    ctx.saveAssessments(cid, [...ctx.getAssessments(cid), ...works]);
    const says = () => rules.lastTime(cellOf('st1'), LAB);
    for (const id of ['made-first', 'made-later', 'made-undated']) give.note('st1', id, LAB, `On ${id}.`);
    give.note('st2', 'made-second', LAB, 'Someone else’s.');
    give.note('st1', 'made-second', 'crit_sci8_lab_comm', 'On another criterion.');
    expect(says()).toEqual({ label: 'Last Time, First:', words: 'On made-first.' });
    give.note('st1', 'made-second', LAB, 'On made-second.');
    expect(says()).toEqual({ label: 'Last Time, Second:', words: 'On made-second.' });
  });

  it('gives the Overall Comment the rubric’s own, and nothing where there is no rubric (N23)', async () => {
    const { ctx, cid, rules, cellOf } = await open();
    const overall = () => ctx.getRubricById(cid, 'rub_sci8_lab').overallComments;
    const was = overall();
    expect(rules.bankAt(cellOf('st1'), null, '').offers).toHaveLength(was.length);
    rules.bankAdded(cellOf('st1'), null, 'Come and see me.');
    expect(overall()).toEqual([...was, 'Come and see me.']);
    expect(rules.bankAt(cellOf('st1', 'made-overall'), null, '')).toBe(null);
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

  it('does not clear the work again over a tick or a row’s comment since; an Overall Comment is put on again beside one', async () => {
    const { ctx, boxes, door, rules, at } = await open();
    const tickElsewhere = box => ctx.Grader.setTick(at.classId, 'st1', 'made-lab', box, true);
    const ticks = () => ctx.getRubricCheckIds(at.classId, 'st1', 'made-lab');
    rules.levelPicked(at, ROW_1, 3);
    door.clearScore(at);
    door.undoLast(at.classId);
    tickElsewhere(boxes[0]);
    expect(door.redoLast(at.classId)).toBe(null);
    expect([door.readMark(at).levels[ROW_1]?.level, ticks()]).toEqual([3, [boxes[0]]]);
    // Nor over a comment written since on a row, which Clear Score takes with it.
    for (const [i, row] of [ROW_1, ROW_2].entries()) {
      door.clearScore(at);
      door.undoLast(at.classId);
      ctx.Grader.setCriterionComment(at.classId, 'st1', 'made-lab', row, `Add dates ${i}.`);
      expect(door.redoLast(at.classId)).toBe(null);
      const card = rules.readGrader({ ...at, order: [], byGroup: false }).cards[i];
      expect(card.comments[0].text).toBe(`Add dates ${i}.`);
    }
    rules.commentLeft(at, 'Better.');
    door.undoLast(at.classId);
    tickElsewhere(boxes[1]);
    expect(door.redoLast(at.classId)).not.toBe(null);
    expect([ctx.getScoreComment(at.classId, 'st1', 'made-lab'), ticks().length]).toEqual(['Better.', 2]);
  });

  it('puts a cleared level back under the comments written since, here or in another tab, and keeps them', async () => {
    const { ctx, door, rules, at } = await open();
    const { Grader } = ctx;
    rules.levelPicked(at, ROW_1, 3);
    const { change } = rules.levelPicked(at, ROW_1, 3); // "Score cleared", with Undo
    rules.commentLeft(at, 'See me.');
    Grader.setCriterionComment(at.classId, 'st1', 'made-lab', ROW_1, 'Add dates.');
    Grader.setCriterionOwn(at.classId, 'st1', 'made-lab', ROW_1, 'You led this.');
    Grader.setReportNote(at.classId, 'st1', 'made-lab', 'Led the lab.');
    expect(door.canUndo(change)).toBe(true);
    door.undoChange(change);
    const now = () => ({ level: door.readMark(at).levels[ROW_1]?.level, comment: door.readMark(at).comment });
    const row = () => {
      const { comments, ownLine } = rules.readGrader({ ...at, order: [], byGroup: false }).cards[0];
      return [comments[0].text, ownLine.text];
    };
    const words = ['Add dates.', 'You led this.'];
    expect(now()).toEqual({ level: 3, comment: 'See me.' });
    expect(row()).toEqual(words);
    door.undoLast(at.classId); // the Overall Comment
    expect(now()).toEqual({ level: 3, comment: '' });
    door.undoLast(at.classId); // the level first picked, on a row that had nothing
    expect(now()).toEqual({ level: undefined, comment: '' });
    expect(row()).toEqual(words);
    expect(ctx.getScoreReportNote(at.classId, 'st1', 'made-lab')).toBe('Led the lab.');
  });

  it('keeps an Overall Comment written after the only score, once that is undone', async () => {
    const { door, rules, at } = await open();
    const quiz = { ...at, studentId: 'st9', assessmentId: 'sci8q1' };
    rules.scoreLeft(quiz, '');
    rules.scoreLeft(quiz, '7');
    const typed = door.lastChange(at.classId);
    rules.commentLeft(quiz, 'See me.');
    door.undoChange(typed);
    expect(door.readMark(quiz)).toMatchObject({ points: null, comment: 'See me.' });
  });

  it('takes back nothing over their own total, added since', async () => {
    const { ctx, door, rules, at } = await open();
    const quiz = { ...at, assessmentId: 'sci8q1' };
    rules.scoreLeft(quiz, '7');
    ctx.Grader.setPoints(at.classId, 'st1', 'sci8q1', 7, 8);
    expect(door.undoLast(at.classId)).toBe(null);
    expect(rules.readGrader({ ...quiz, order: [], byGroup: false }).score).toMatchObject({
      text: '7',
      outOf: '8',
    });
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
      at.ctx.FullVisionRules.readGrader({
        classId: at.cid,
        assessmentId,
        studentId: sid,
        order: [],
        byGroup: false,
      });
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

describe('Return and Take Back', () => {
  const PAIR = ['st1', 'st2', 'st3']; // st3 is graded separately

  /** What today's foot, Show and Take Back do for each press (assign-returns.ts, take-back-ui.ts), but for one thing: the
      foot also asks `returnArea` for marks, so marks drawn in Mark Up on a returned grade wait for a Return there. Neither
      this nor the new Grader's `readReturnState` asks for them, which comes with Mark Up. */
  function todaysReturns({ ctx, cid }) {
    const { Grader, GraderWork, GradeState } = ctx;
    const everyone = ctx.sortStudents(ctx.getStudents(cid), 'lastName').map(({ id }) => id);
    const work = aid => ctx.getAssessments(cid).find(({ id }) => id === aid);
    const unit = (sid, aid) =>
      ctx.groupGradingUnits(cid, work(aid), everyone)?.find(u => u.group && u.linked.includes(sid))?.linked ?? [sid];
    return {
      return(sid, aid) {
        const ids = unit(sid, aid);
        const area = GraderWork.returnArea(cid, work(aid), sid, ids, { revisions: true });
        if (area?.kind === 'draft') Grader.returnGrades(cid, aid, ids);
      },
      returnAll(aid) {
        const waiting = GraderWork.draftsIn(cid, aid, everyone);
        const holds = GradeState.holds(ctx.getReturnSettings(cid));
        if (holds && waiting.length) Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting));
      },
      takeBack: (sid, aid) => ctx.FullVisionDoor.takeBackGrades(cid, aid, unit(sid, aid)), // takeBackReturn alone
    };
  }

  function rebuiltReturns({ ctx, cid }) {
    const { FullVisionRules: rules, FullVisionDoor: door } = ctx;
    const press = (action, studentId, assessmentId) => {
      const place = { classId: cid, assessmentId, studentId, order: [], byGroup: false, opened: null };
      if (rules.returnChose(place, action).question) rules.returnAgreed(place, action);
      door.takeBackNow(); // its six seconds are over
    };
    return {
      return: (sid, aid) => press('return', sid, aid),
      returnAll: aid => press('returnAll', 'st1', aid),
      takeBack: (sid, aid) => press('takeBack', sid, aid),
    };
  }

  /** Every way a grade goes to a student and comes back. */
  function giveAndTake({ ctx, cid }, give, work, look = () => {}) {
    const row = aid => ctx.FullVisionDoor.readAssessments(cid).find(({ id }) => id === aid).rows[0].id;
    const [lab, team, points, words] = [work.levels, work.team, work.points, work.words];
    const [a, b, apart, d, e] = work.who;
    const steps = [
      () => give.level(a, lab, row(lab), 3),
      () => give.return(a, lab),
      () => give.level(a, lab, row(lab), 2), // changed: a draft over the grade they have (Q7)
      () => give.level(a, lab, row(lab), 3), // put back as it was: none
      () => give.note(a, lab, row(lab), 'Add dates.'),
      () => give.return(a, lab),
      () => give.level(a, lab, row(lab), 3), // cleared
      () => give.return(a, lab), // and returned: the comment alone is left (Q8)
      () => give.return(b, lab), // nothing graded
      () => give.comment(b, words, 'See me.'), // a comment alone (Q9, Q10)
      () => give.return(b, words),
      () => give.level(b, lab, row(lab), 2),
      () => give.status(b, lab, 'EXC'), // never a draft (Q15)
      () => give.return(b, lab),
      () => give.status(b, lab, 'LATE'),
      () => give.points(a, points, '7'),
      () => give.points(b, points, '9'),
      () => give.points(d, points, '4'),
      () => give.returnAll(points),
      () => give.points(b, points, '8'),
      () => give.takeBack(b, points), // under a draft too (Q21)
      () => give.takeBack(d, points),
      () => give.points(d, points, '5'),
      () => give.return(d, points), // Before and After (Q25)
      () => give.level(a, team, row(team), 3), // a group's (Q12)
      () => give.level(apart, team, row(team), 1),
      () => give.return(b, team),
      () => give.level(b, team, row(team), 2),
      () => give.return(apart, team),
      () => give.takeBack(a, team),
      () => give.return(a, team),
      () => give.level(e, lab, row(lab), 4),
      () => give.returnAll(lab),
    ];
    steps.forEach((step, i) => {
      step();
      look(i);
    });
  }

  /** The moments they were done, which are never the same twice. */
  const undated = value =>
    JSON.parse(JSON.stringify(value).replace(/"\d{4}-\d\d-\d\dT[\d:.]+Z"/g, '"then"')); // prettier-ignore

  /** What is kept, what each student has been given, and each count. */
  function handedOut(at, works) {
    const { ctx, cid } = at;
    const ids = ctx.getStudents(cid).map(({ id }) => id);
    const { scores, statuses, grades } = stored(at);
    const counts = aid => {
      const { oldest, ...rest } = ctx.GraderWork.workCounts(cid, aid);
      return rest;
    };
    const returns = works.map(aid => ctx.getGradeReturns(cid)[aid] ?? null);
    return undated({
      kept: { scores, statuses, grades, returns },
      given: Object.entries(ctx.getReturnedScores(cid)).map(([sid, list]) => [
        sid,
        list.filter(({ assessmentId }) => works.includes(assessmentId)).map(({ id, created, ...entry }) => entry),
      ]),
      shown: ids.map(sid => ctx.withReturnedOnly(() => ctx.studentGradeSummary(cid, sid, null))),
      counts: works.map(counts),
    });
  }

  async function openWith(choice) {
    const at = await openIn('both');
    const { ctx, cid } = at;
    ctx.setStudentPageSwitch(cid, true, choice);
    const made = { date: '2026-12-01', type: 'summative', tagIds: [] };
    const work = [
      { id: 'r-lab', title: 'Lab', rubricId: 'rub_sci8_lab', ...made },
      { id: 'r-words', title: 'Words', rubricId: 'rub_sci8_lab', ...made },
      { id: 'r-points', title: 'Quiz', scoreMode: 'points', maxPoints: 10, ...made },
      { id: 'r-team', title: 'Team', rubricId: 'rub_sci8_lab', ...made },
    ];
    Object.assign(work[3], { collaboration: 'group', groups: [PAIR], gradedSeparately: ['st3'] });
    ctx.saveAssessments(cid, [...ctx.getAssessments(cid), ...work]);
    return at;
  }
  const DEMO = { levels: 'r-lab', words: 'r-words', points: 'r-points', team: 'r-team', who: [...PAIR, 'st4', 'st5'] };
  const WORKS = ['r-lab', 'r-words', 'r-points', 'r-team'];

  it.each(['on_return', 'on_save'])(
    'keep the same, give each student the same and count the same after every press (%s)',
    { timeout: 60000 }, // 5 s here, and 18 s or more on GitHub's machines
    async choice => {
      const [today, rebuild] = [await openWith(choice), await openWith(choice)];
      const then = [];
      giveAndTake(today, { ...todays(today), ...todaysReturns(today) }, DEMO, () => then.push(handedOut(today, WORKS)));
      giveAndTake(rebuild, { ...rebuilt(rebuild), ...rebuiltReturns(rebuild) }, DEMO, i =>
        expect(handedOut(rebuild, WORKS), `after step ${i}`).toEqual(then[i]),
      );
      const given = new Set(then.map(({ given: each }) => JSON.stringify(each)));
      expect(given.size).toBeGreaterThan(choice === 'on_return' ? 12 : 10);
    },
  );

  it('send the server the same', async () => {
    const id = n => `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const open = async () => {
      const { gradebook, ...rest } = syntheticClass();
      const [first] = gradebook.assessments;
      const who = gradebook.students.map(student => student.enrollment_id ?? student.id);
      const groups = {
        collab_mode: 'groups',
        collab_config: { groups: [who.slice(0, 3)], gradedSeparately: [who[2]] },
      };
      const work = [
        { ...first, id: id(370), title: 'Lab' },
        { ...first, id: id(371), title: 'Words' },
        { ...first, id: id(372), title: 'Quiz', score_mode: 'points', max_points: 10, tag_ids: [] },
        { ...first, id: id(373), title: 'Team', ...groups },
      ];
      const course = { ...gradebook.course, student_page_enabled: true, return_grades: 'on_return' };
      const host = serverWith({
        ...rest,
        gradebook: { ...gradebook, course, assessments: [...gradebook.assessments, ...work] },
      });
      host.answers.list_course_grade_returns = () => ({});
      const { ctx } = await runPack({ pack: packDoorForMac, host });
      ctx.FullVisionTeacher.setOnline(true);
      const cid = await ctx.FullVisionDoor.openFullVision();
      await settle(50);
      return { at: { ctx, cid }, host, who };
    };
    const sentBy = async (give, returns) => {
      const { at, host, who } = await open();
      const work = { levels: id(370), words: id(371), points: id(372), team: id(373), who };
      giveAndTake(at, { ...give(at), ...returns(at) }, work);
      const { readSaving } = at.ctx.FullVisionDoor;
      for (let tries = 0; tries < 300 && readSaving().state !== 'saved'; tries++) await settle(10);
      expect(readSaving().state).toBe('saved');
      const writes = host.requests.filter(({ path }) => /rpc\/(upsert|save|set|clear|return|take)_/.test(path));
      return writes.map(({ path, body }) => {
        const { p_idempotency_key, p_made_ms_ago, ...said } = body;
        // The server keeps the newer of two devices' marks by it (Q16).
        return [path.split('/').at(-1), said, typeof p_made_ms_ago];
      });
    };
    const [then, now] = [await sentBy(todays, todaysReturns), await sentBy(rebuilt, rebuiltReturns)];
    for (const call of ['return_grades', 'take_back_return']) expect(then.map(([name]) => name)).toContain(call);
    expect(undated(now)).toEqual(undated(then));
    const marks = now.filter(([name]) => /score|status|rubric/.test(name));
    expect(marks.length).toBeGreaterThan(10);
    expect(marks.filter(([, , age]) => age !== 'number')).toEqual([]);
  });

  /** A lab in a class that holds grades, with the foot and Show as the Grader reads them. */
  async function openLab(students = 2) {
    const at = await openWith('on_return');
    const { FullVisionDoor: door, FullVisionRules: rules } = at.ctx;
    const [row] = door.readAssessments(at.cid).find(({ id }) => id === 'r-lab').rows;
    const place = (studentId, assessmentId = 'r-lab') =>
      Object.assign({ classId: at.cid, studentId, assessmentId }, { order: [], byGroup: false, opened: null });
    for (let n = 1; n <= students; n++) rules.levelPicked(place(`st${n}`), row.id, 3);
    const foot = sid => rules.readGrader(place(sid)).returning;
    const level = sid => door.readMark(place(sid)).levels[row.id]?.level ?? null;
    return { ...at, door, rules, row: row.id, place, foot, level };
  }

  it('ends an Undo of what was just returned, and leaves another student’s (Q13, Q7)', async () => {
    const { cid, door, rules, row, place, foot, level } = await openLab();
    const change = door.lastChange(cid); // on st2
    giveBack(rules, place('st1'));
    expect(door.canUndo(change)).toBe(true);
    giveBack(rules, place('st2'));
    expect(door.canUndo(change)).toBe(false);
    expect([door.undoLast(cid), door.undoLast(cid)]).toEqual([null, null]);
    expect([level('st1'), level('st2')]).toEqual([3, 3]);
    expect(foot('st2').words).toMatch(/^Returned [A-Z]/);

    rules.levelPicked(place('st2'), row, 2);
    door.undoLast(cid);
    expect(foot('st2').words).toMatch(/^Returned [A-Z]/); // as it was: no draft
  });

  it('refuses an Undo from before a Return, though a partner was marked Excused in between (Q13)', async () => {
    const { ctx, cid, door, rules, row, place } = await openLab(0);
    const [mine, partner] = [place('st1', 'r-team'), place('st2', 'r-team')];
    const score = () => door.readMark(mine).levels[row]?.level;
    rules.levelPicked(mine, row, 3);
    const change = door.lastChange(cid);
    ctx.Grader.setStatus(cid, partner.studentId, 'r-team', 'EXC');
    expect(door.canUndo(change)).toBe(true); // the partner's status alone doesn't stop it
    giveBack(rules, mine);
    expect(door.canUndo(change)).toBe(false);
    expect([door.undoChange(change), score()]).toEqual([null, 3]);
  });

  it('ends an Undo of what was returned on another device, and no other (Q13)', async () => {
    const { ctx, cid, door, rules, row, place, level } = await openLab();
    const elsewhere = aid => ctx.Grader.returnGrades(cid, aid, ['st1']);
    const one = door.lastChange(cid); // on st2
    rules.levelPicked(place('st1'), row, 2);
    const change = door.lastChange(cid);
    elsewhere('r-lab');
    expect([door.canUndo(change), door.canUndo(one)]).toEqual([false, true]);
    expect([door.undoChange(change), level('st1')]).toEqual([null, 2]);

    // Put back to the grade they have, so no draft; then given another comment, there.
    rules.levelPicked(place('st1'), row, 4);
    rules.levelPicked(place('st1'), row, 2);
    const back = door.lastChange(cid);
    ctx.Grader.setOverallComment(cid, 'st1', 'r-lab', 'Add dates.');
    expect(door.canUndo(back)).toBe(true);
    elsewhere('r-lab');
    expect([door.undoChange(back), level('st1')]).toEqual([null, 2]);

    // A partner's grade, given there, is the pair's.
    rules.levelPicked(place('st2', 'r-team'), row, 3);
    const team = door.lastChange(cid);
    elsewhere('r-team');
    expect(door.canUndo(team)).toBe(false);
  });

  it('keeps an Undo made after a Return, once the server’s own row for the Return is in (Q13)', async () => {
    const { ctx, cid, door, rules, row, place, level } = await openLab();
    giveBack(rules, place('st1'));
    rules.levelPicked(place('st1'), row, 2);
    const rows = plain(ctx.getGradeReturns(cid));
    rows['r-lab'].st1.returned_at = '2027-01-01T00:00:00.000Z';
    rows['r-lab'].st1.returned_copy.quiz = { marks: {} }; // as the server sends a quiz's
    ctx._loadGradeReturns(cid, rows);
    door.undoLast(cid);
    expect(level('st1')).toBe(3);
  });

  it('keeps an Undo over a grade taken back since (Q13)', async () => {
    const { cid, door, rules, row, place } = await openLab();
    giveBack(rules, place('st1'));
    rules.levelPicked(place('st1'), row, 2);
    door.takeBackGrades(cid, 'r-lab', ['st1']);
    expect(door.canUndo(door.lastChange(cid))).toBe(true);
  });

  it('returns a grade to the partner too when one of the pair is asked about, as today’s does (Q12)', async () => {
    const { ctx, cid, door, rules, row, place } = await openLab(0);
    rules.levelPicked(place('st1', 'r-team'), row, 3);
    expect(ctx.GradeState.returnTogether(cid, 'r-team', ['st1'])).toEqual(['st1', 'st2']);
    expect(door.returnGrades(cid, 'r-team', ['st1'])).toBe(true);
    expect(ctx.GradeState.draftsIn(cid, 'r-team', PAIR)).toEqual([]);
    expect(door.readReturned(cid, 'r-team', PAIR).students).toEqual(['st1', 'st2']);
  });

  it('does nothing for Return where no draft waits: one on its way back stays on its way (Q1, Q22)', async () => {
    const { door, rules, place, foot } = await openLab();
    giveBack(rules, place('st1'));
    const { change } = rules.returnChose(place('st1'), 'takeBack').told;
    giveBack(rules, place('st1'));
    expect(door.canUndo(change)).toBe(true);
    door.undoChange(change);
    expect(foot('st1').words).toMatch(/^Returned [A-Z]/);
  });

  it('takes the grade back when the tab closes inside the six seconds (Q22)', async () => {
    const { ctx, cid, rules, place } = await openLab();
    giveBack(rules, place('st1'));
    rules.returnChose(place('st1'), 'takeBack');
    const taken = () => Boolean(ctx.getGradeReturn(cid, 'st1', 'r-lab').taken_back_at);
    expect(taken()).toBe(false);
    let atClose; // what the data layer's own last save finds
    ctx.window.addEventListener('pagehide', () => (atClose = taken()));
    ctx.window.dispatchEvent({ type: 'pagehide' });
    expect(atClose).toBe(true);
  });

  it('keeps a comment begun before a Return apart from what is added after it (Q13)', async () => {
    const { cid, door, rules, row, place, foot } = await openLab();
    const onRow = () => rules.readGrader(place('st1')).cards[0].comments[0].text;
    const cases = [
      [text => rules.commentLeft(place('st1'), text), () => door.readMark(place('st1')).comment],
      [text => rules.rowCommentLeft(place('st1'), row, 'comment', text), onRow],
    ];
    for (const [says, comment] of cases) {
      says('Add');
      says('Add dates.');
      door.undoLast(cid);
      expect(comment()).toBe('');
      says('Add dates.');
      giveBack(rules, place('st1'));
      says('Add dates. And names.');
      door.undoLast(cid);
      expect(comment()).toBe('Add dates.');
      expect(foot('st1').mark).toBe('');
    }
  });

  it('returns and takes back the group on the page once the one it was opened on has left it (P1)', async () => {
    const { ctx, cid, door, rules, row, place } = await openLab(0);
    const change = more =>
      ctx.saveAssessments(
        cid,
        ctx.getAssessments(cid).map(each => (each.id === 'r-team' ? { ...each, ...more } : each)),
      );
    const page = rules.openOn(place('st2', 'r-team'), 'st2');
    rules.levelPicked(rules.readGrader(page).cell, row, 3);
    change({ gradedSeparately: ['st2', 'st3'] });
    rules.levelPicked(place('st2', 'r-team'), row, 1); // their own, a Draft
    const drafts = () => ctx.GradeState.draftsIn(cid, 'r-team', PAIR);
    expect(drafts()).toEqual(['st1', 'st2']);
    giveBack(rules, page);
    expect(drafts()).toEqual(['st2']);
    expect(rules.readGrader(page)).toMatchObject({ cell: { studentId: 'st1' }, returning: { mark: '' } });
    rules.returnChose(page, 'takeBack');
    door.takeBackNow();
    expect(drafts()).toEqual(['st1', 'st2']);
    change({ groups: [] });
    expect(rules.readGrader(page)).toBe(null);
    giveBack(rules, page); // the page is closing: nobody's
    expect(drafts()).toEqual(['st1', 'st2']);
  });

  it('takes a grade back only once it can no longer be undone, by its message or ⌘Z (Q22, Q26)', async () => {
    const { cid, door, rules, place, foot } = await openLab();
    const given = () => door.readReturned(cid, 'r-lab', ['st1']).students.length;
    const taken = () => foot('st1').mark === 'Draft';
    giveBack(rules, place('st1'));
    const { told } = rules.returnChose(place('st1'), 'takeBack');
    const offers = foot('st1').menu.some(({ action }) => action === 'takeBack');
    expect([taken(), offers, door.canUndo(told.change)]).toEqual([false, false, true]);
    door.undoChange(told.change);
    expect([taken(), given()]).toEqual([false, 1]);
    door.redoLast(cid);
    expect([taken(), given()]).toEqual([false, 0]);
    door.undoLast(cid);
    expect([taken(), given()]).toEqual([false, 1]);

    const again = rules.returnChose(place('st1'), 'takeBack').told.change;
    giveBack(rules, place('st2')); // goes now
    expect([taken(), door.canUndo(again)]).toEqual([true, false]);
    expect(door.lastChange(cid)).not.toBe(again); // ⌘Z goes to the change before it
    giveBack(rules, place('st1'));
    expect(taken()).toBe(false);
  });

  it('leaves out of Return N Graded a student with an answer to assess, and on that student asks (decision 4)', async () => {
    const { ctx, cid, rules, place } = await openLab(0);
    const quiz = 'sci8-quiz-plant-growth';
    const waiting = Object.keys(ctx.QuizPiece.assessing(cid, quiz));
    const [first, second] = [waiting[0], ctx.getStudents(cid).find(({ id }) => !waiting.includes(id)).id];
    ctx.Grader.setOverallComment(cid, first, quiz, 'See me.');
    const drafts = () => ctx.GradeState.draftsIn(cid, quiz, [first, second]);
    expect(rules.readGrader(place(first, quiz)).show.returnAll).toBe(null);
    ctx.Grader.setOverallComment(cid, second, quiz, 'See me too.');
    const { question } = rules.returnChose(place(second, quiz), 'returnAll');
    expect(question.message).toMatch(/Not returned: \w+, with an answer still to assess\./);
    rules.returnAgreed(place(second, quiz), 'returnAll');
    expect(drafts()).toEqual([first]);
    expect(rules.returnChose(place(first, quiz), 'returnNext').question.message).toMatch(
      / has an answer still to assess\.$/,
    );
    expect(drafts()).toEqual([first]);
    rules.returnAgreed(place(first, quiz), 'returnNext');
    expect(drafts()).toEqual([]);
  });
});

describe('The lines that decide a grade', () => {
  async function open(style) {
    const at = await openIn(style);
    const { ctx, cid } = at;
    const page = (studentId, assessmentId) =>
      ctx.FullVisionRules.readGrader({ classId: cid, assessmentId, studentId, order: [], byGroup: false });
    return {
      ...at,
      page,
      words: (sid, aid) => page(sid, aid).grade.words,
      give: rebuilt(at),
      /** What is kept of one student's work: each row's score. */
      kept: (sid, aid) =>
        (ctx.getScores(cid)[sid] || [])
          .filter(entry => entry.assessmentId === aid)
          .map(({ tagId, score }) => [tagId, score]),
      status: (sid, aid) => ctx.getAssignmentStatus(cid, sid, aid),
    };
  }

  it('Six-Point counts as 1, 1+, 2, 3, 3+ and 4, on the button, as saved and in the student’s grade (L16)', async () => {
    const SCALE = [
      ['1 Unacceptable (counts as Emerging)', 1, 0, '1.0'],
      ['2 Inadequate (counts as Emerging +)', 1, 1, '1.3'],
      ['3 Barely Adequate (counts as Developing)', 2, 0, '2.0'],
      ['4 Competent (counts as Proficient)', 3, 0, '3.0'],
      ['5 Proficient (counts as Proficient +)', 3, 1, '3.3'],
      ['6 Superior (counts as Extending)', 4, 0, '4.0'],
    ];
    for (const presses of [todays, rebuilt]) {
      const at = await open('proficiency');
      const { ctx, cid } = at;
      const [six, others] = [ctx.getRubricById(cid, 'six'), ctx.getRubrics(cid).filter(({ id }) => id !== 'six')];
      const criteria = six.criteria.map(criterion => ({ ...criterion, tagIds: ['PA5'] }));
      ctx.saveRubrics(cid, [...others, { ...six, criteria }]);
      ctx.saveScores(cid, { ...ctx.getScores(cid), st7: [] }); // so this is all her grade is made of
      const given = SCALE.map((_, i) => {
        presses(at).level('st7', 'made-six', 'six-2', i + 1);
        const [{ score, mod }] = ctx.getScores(cid).st7;
        const { tip } = at.page('st7', 'made-six').cards[1].levels[i];
        return [tip, score, mod || 0, ctx.studentGradeSummary(cid, 'st7', null).text];
      });
      expect(given).toEqual(SCALE);
    }
  });

  it.each([
    ['proficiency', ['Emerging (1.0)', 'Developing (2.0)', 'Developing (1.7)']],
    ['letter', ['Emerging (25%)', 'Developing (50%)', 'Developing (42%)']],
    ['both', ['Emerging (1.0 · 25%)', 'Developing (2.0 · 50%)', 'Developing (1.7 · 42%)']],
  ])(
    'the foot of a %s class has the grade as the class gives it, new after every change (L6)',
    async (style, levels) => {
      const { give, words } = await open(style);
      const said = (aid, ...presses) =>
        presses.map(press => {
          press();
          return words('st1', aid);
        });
      const level = k => () => give.level('st1', 'made-overall', 'overall', k);
      const mark = to => () => give.mark('st1', 'sci8a13', to);
      expect(words('st1', 'made-overall')).toBe('Not Graded');
      const minus = () => give.sign('st1', 'made-overall', 'overall', -1);
      expect(said('made-overall', level(1), level(2), minus, level(2))).toEqual([...levels, 'Not Graded']);
      expect(said('sci8q1', () => give.points('st1', 'sci8q1', '7'))).toEqual(['7 of 10']);
      expect(words('st1', 'sci8a13')).toBe('Complete');
      const marks = said('sci8a13', mark('incomplete'), mark('incomplete'), mark('complete'));
      expect(marks).toEqual(['Incomplete', 'Not Graded', 'Complete']);
    },
  );

  it('extra credit stops at twice the total, and over that or below 0 the last score stays, with why (L39)', async () => {
    const { give, kept, page } = await open('proficiency');
    const typed = text => [give.points('st1', 'sci8q1', text)?.words ?? '', page('st1', 'sci8q1').score.text];
    expect(typed('20')).toEqual(['', '20']);
    const over = 'This is out of 10, and extra credit stops at 20.';
    expect(typed('20.01')).toEqual([`Cece: 20.01 was not saved. ${over}`, '20']);
    expect(typed('-1')).toEqual(['Cece: -1 was not saved. A score can’t be below 0.', '20']);
    expect(kept('st1', 'sci8q1')).toEqual([[expect.any(String), 20]]);
  });

  it('Missing saves a 0 for each row only where there is no score and no comment (M6)', async () => {
    const { give, kept, status } = await open('proficiency');
    const rows = { 'made-six': ['six-1', 'six-2'], 'made-lost': ['PA5', 'CM1'] };
    for (const [aid, ids] of Object.entries(rows)) {
      give.status('st1', aid, 'NS');
      expect(kept('st1', aid)).toEqual(ids.map(id => [id, 0]));
      give.comment('st2', aid, 'Not in.');
      give.level('st3', aid, ids[0], 3);
      const before = ['st2', 'st3'].map(sid => kept(sid, aid));
      for (const sid of ['st2', 'st3']) give.status(sid, aid, 'NS');
      expect(['st2', 'st3'].map(sid => kept(sid, aid))).toEqual(before);
      expect(['st1', 'st2', 'st3'].map(sid => status(sid, aid))).toEqual(['NS', 'NS', 'NS']);
    }
    // Points and Complete/Incomplete, with none.
    give.points('st1', 'sci8q1', '');
    give.mark('st1', 'sci8a13', 'complete');
    for (const aid of ['sci8q1', 'sci8a13']) {
      const before = kept('st1', aid);
      expect(before.filter(([, score]) => score !== null)).toEqual([]);
      give.status('st1', aid, 'NS');
      expect([kept('st1', aid), status('st1', aid)]).toEqual([before, 'NS']);
    }
  });

  it('a comment on work with no score leaves it unscored, and every grade as it was (N10)', async () => {
    const { ctx, cid, give, words, page } = await open('both');
    give.points('st1', 'sci8q1', '');
    give.mark('st1', 'sci8a13', 'complete'); // takes it off
    const grades = () => ctx.getStudents(cid).map(({ id }) => plain(ctx.studentGradeSummary(cid, id, null)));
    const before = grades();
    for (const aid of ['made-six', 'made-lost', 'made-overall', 'sci8q1', 'sci8a13']) {
      const cell = { classId: cid, studentId: 'st1', assessmentId: aid };
      const shown = plain(ctx.FullVisionDoor.readCellShown(cid, 'st1', aid));
      expect(words('st1', aid), aid).toBe('Not Graded');
      give.comment('st1', aid, 'See me.');
      expect(ctx.FullVisionDoor.readMark(cell).comment, aid).toBe('See me.');
      expect(words('st1', aid), aid).toBe('Not Graded');
      expect(page('st1', aid).cards.flatMap(card => card.levels.filter(level => level.isChosen))).toEqual([]);
      expect(plain(ctx.FullVisionDoor.readCellShown(cid, 'st1', aid)), aid).toEqual(shown);
    }
    expect(grades()).toEqual(before);
  });

  it('work whose rubric can’t be found is graded by each of its competencies (L24)', async () => {
    const { give, kept, page, words } = await open('proficiency');
    const { kind, heading, cards } = page('st1', 'made-lost');
    expect([kind, heading]).toEqual(['competencies', 'Competencies']);
    expect(cards.map(({ rowId, name }) => [rowId, name])).toEqual([
      ['PA5', 'Drawing Conclusions'],
      ['CM1', 'Sharing Findings'],
    ]);
    give.level('st1', 'made-lost', 'PA5', 2);
    give.level('st1', 'made-lost', 'CM1', 3);
    expect(kept('st1', 'made-lost')).toEqual([
      ['PA5', 2],
      ['CM1', 3],
    ]);
    expect(words('st1', 'made-lost')).toBe('Proficient (2.5)');
  });

  it('a score changed later somewhere else is the one read everywhere (L43)', async () => {
    const read = async givesFirst => {
      const { ctx, cid, give, page } = await open('both');
      const { FullVisionDoor: door, FullVisionRules: rules } = ctx;
      const everywhere = () =>
        plain({
          grader: page('st1', 'sci8q1'),
          gradebook: rules.readSheet(cid, rules.firstChoices()),
          classResults: [door.readClassAverage(cid, 'sci8q1'), door.readScoreSpread(cid, 'sci8q1')],
          grades: ctx.getStudents(cid).map(({ id }) => ctx.studentGradeSummary(cid, id, null)),
        });
      if (givesFirst) give.points('st1', 'sci8q1', '4');
      const first = givesFirst && everywhere();
      ctx.Grader.setPoints(cid, 'st1', 'sci8q1', 9);
      return [first, everywhere()];
    };
    const [[typed, later], [, only]] = [await read(true), await read(false)];
    for (const place of Object.keys(only)) expect(later[place], place).not.toEqual(typed[place]);
    expect(later).toEqual(only);
  });
});
