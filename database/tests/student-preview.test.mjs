// Who can see what: Preview as a Student shows a teacher what the student's own page would, and never more. What the layer
// writes for it (layer/student-page/) is held to what the student's phone is sent, all of it, as a class goes on.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { openHandouts } from '../../layer/handouts.ts';
import { feedbackReply, markupOn } from '../../layer/student-page/feedback.ts';
import { quizBack, quizStands } from '../../layer/student-page/quiz.ts';
import { pageReply } from '../../layer/student-page/page.ts';
import { groupReply, workReply } from '../../layer/student-page/work.ts';
import { openStudents } from '../../layer/students.ts';
import { makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { openPage } from './student-app.mjs';
import { addClass, addTeacher, change, deviceFor, fields } from './world.mjs';
import { handIn, picture, workApp } from './work-app.mjs';

let stop = () => {};
before(() => {
  stop = makeDatabase();
});
after(() => stop());

const BORN = { birthday: '2011-02-03' };
const without = (reply, ...names) =>
  Object.fromEntries(Object.entries(reply).filter(([name]) => !names.includes(name)));
/** Not told to a teacher's device: writing, work on its way, what the student said of it, and the phone's own. */
const PHONES = ['status', 'expires_at', 'classes'];
function asTold(route, reply) {
  const told = without(reply, ...PHONES, ...(route === 'feedback' ? ['last_plan', 'show_my_learning'] : []));
  const trim = {
    page: each => each,
    'group-work': each => each,
    work: each => ({ ...without(each, 'draft', 'sending'), sent: each.sent && without(each.sent, 'writing') }),
    // When a revision was asked for is kept by the server alone.
    feedback: each => ({
      ...without(each, 'reflection'),
      revision: each.revision && without(each.revision, 'asked_at'),
    }),
  }[route];
  // The phone's server puts the comment bank's words for a Next Step beside it, and the preview its own.
  const learning = told.learning && { learning: without(told.learning, 'next_steps') };
  return { ...told, ...learning, assessments: told.assessments.map(trim) };
}

/** A class of Ada's and Ben's, open on a teacher's device, and Ada's phone. */
async function open() {
  const mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  const device = await workApp(mine);
  const { app, things, files } = device;
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Etc/GMT+7' }).format(new Date());
  const parts = {
    ...device,
    changes: app,
    today,
    students: openStudents({ changes: app, things, newId: randomUUID }),
    handouts: openHandouts({ changes: app, things, files, newId: randomUUID }),
  };
  const press = async (...edits) => {
    await deviceFor(mine.owner, mine).send(edits.map(each => change(each)));
    await app.send();
  };
  const at = work => ({ student: mine.ada, work });
  return { mine, device, app, files, parts, press, at, whose: { classId: mine.id, student: mine.ada } };
}

test('Preview as a Student is what the student’s phone is sent, whatever has been marked, returned, handed in or left out', async () => {
  const { mine, device, app, files, parts, press, at, whose } = await open();
  const [points, group, draft, later, category, unit, folder, course] = Array.from({ length: 8 }, () => randomUUID());
  const piece = { here: true, scoring: 'complete', assigned: '2026-10-01' };
  await press(
    fields('class', mine.id, {
      studentPage: true,
      returns: 'on_return',
      sendWork: true,
      reflect: true,
      showOverall: true,
      gradingStyle: 'both',
      terms: [{ number: 1, name: 'Term 1', starts: '2026-09-01', ends: '2027-06-30' }],
    }),
    fields('person', mine.adaPerson, { born: BORN.birthday, preferred: 'Addie' }),
    [
      ...fields('category', category, { here: true, name: 'Labs', weight: 100, position: 0 }),
      ...fields('unit', unit, { here: true, name: 'Cells' }),
      ...fields('folder', folder, { here: true, name: 'Inquiry' }),
      ...fields('course', course, { here: true, name: 'Science 8' }),
    ],
    fields('competency', mine.competency, { folder, course, iCan: ['I can ask.'], bankId: 'x' }),
    fields('assessment', mine.lab, {
      category,
      unit,
      core: ['CRT', 'COM'],
      takes: ['photos', 'writing'],
      due: '2026-10-09',
      afterDue: 'term',
    }),
    fields('assessment', points, {
      ...piece,
      scoring: 'points',
      outOf: 20,
      title: 'Points',
      competencies: [mine.competency],
    }),
    fields('assessment', group, {
      ...piece,
      title: 'Poster',
      way: 'group',
      groupWork: 'group',
      groups: [[mine.ada, mine.ben]],
      takes: ['photos', 'files'],
    }),
    fields('assessment', draft, { ...piece, title: 'Not yet', isDraft: true }),
    fields('assessment', later, { ...piece, title: 'Later', assigned: '2099-01-01' }),
  );
  const phone = await openPage(mine, mine.ada, BORN);
  const same = async when => {
    await app.send();
    const told = {
      page: pageReply(parts, whose),
      work: workReply(parts, whose),
      'group-work': groupReply(parts, whose),
      feedback: feedbackReply(parts, whose),
    };
    for (const [route, reply] of Object.entries(told))
      assert.deepEqual(reply, asTold(route, await phone(route)), `${when}: ${route}`);
    return told;
  };
  await same('nothing marked');

  const secret = `Not returned ${randomUUID()}`;
  await press([
    { ...at(mine.lab), part: 'level', criterion: mine.method, put: { level: 3, sign: 1 } },
    { ...at(mine.lab), part: 'line', criterion: mine.method, put: 'Clear steps.' },
    { ...at(mine.lab), part: 'tick', checkbox: mine.box, put: true },
    { ...at(points), part: 'score', put: { points: 17 } },
    { ...at(points), part: 'comment', put: 'Nearly.' },
  ]);
  const drafts = await same('marked, not returned');
  assert.ok(!JSON.stringify(drafts).includes('Clear steps.'));

  const sent = await handIn(device, mine, { student: mine.ada });
  const [ticked, noted, rubbed] = [randomUUID(), randomUUID(), randomUUID()];
  const note = text => ({ type: 'note', x: 0.5, y: 0.5, text });
  device.markups.save(mine.id, sent, [
    { id: ticked, put: { type: 'tick', x: 0.1, y: 0.1 } },
    { id: noted, put: note('Which one?') },
    { id: rubbed, put: note('Good') },
  ]);
  await app.send();
  device.returns.give(mine.id, mine.lab, [mine.ada]);
  device.returns.give(mine.id, points, [mine.ada]);
  await app.send();
  const back = await same('returned');
  assert.equal(back.feedback.assessments[0].marks.notes, 2);

  // Changed since: they still have what they were given.
  device.markups.save(mine.id, sent, [
    { id: ticked, put: { type: 'tick', x: 0.1, y: 0.1 } },
    { id: noted, put: note(secret) },
  ]);
  await press([
    { ...at(mine.lab), part: 'level', criterion: mine.method, put: { level: 1, sign: 0 } },
    { ...at(mine.lab), part: 'comment', put: secret },
  ]);
  assert.ok(!JSON.stringify(await same('changed since')).includes(secret));
  const { files: pages } = await phone('markup', { assessment_id: mine.lab });
  const drawn = [...markupOn(parts, whose, mine.lab)].map(([file, marks]) => [
    file,
    marks.map(({ id, put }) => ({ ...put, id })),
  ]);
  assert.deepEqual(
    drawn,
    pages.map(({ file_id: file, marks }) => [file, marks.marks]),
  );

  // Scored another way, and changed back.
  await press(fields('assessment', points, { scoring: 'complete', outOf: null }));
  await same('points changed to Complete/Incomplete');
  await press(fields('assessment', points, { scoring: 'points', outOf: 20 }));
  await same('changed back to points');

  await press(
    [{ ...at(points), part: 'status', put: 'missing' }],
    [{ ...at(mine.lab), part: 'status', put: 'excused' }],
  );
  await same('Missing and Excused');
  await press([{ ...at(points), part: 'status', put: 'late' }], [{ ...at(mine.lab), part: 'status', put: null }]);
  device.returns.revise(mine.id, at(points), { whatToFix: 'Question 4', reviseBy: '2026-12-20', criteria: [] });
  await same('asked for again');
  device.returns.takeBack(mine.id, mine.lab, [mine.ada]);
  await same('taken back');

  // Ben hands in for them both, and is then Missing.
  const { change: added } = await device.handins.add(mine.id, { student: mine.ben, work: group }, [picture()], 'new');
  assert.ok(added);
  await app.send();
  await files.send();
  const [bens] = device.handins.of(mine.id, { student: mine.ben, work: group });
  const place = { handin: bens.id, file: bens.files[0].id };
  device.markups.save(mine.id, place, [{ id: randomUUID(), put: note('For both') }]);
  device.returns.give(mine.id, group, [mine.ada, mine.ben]);
  const both = await same('a group’s work');
  assert.ok(both.feedback.assessments.some(({ id, marks }) => id === group && marks?.notes === 1));
  await press([{ student: mine.ben, work: group, part: 'status', put: 'missing' }]);
  await same('a mate who is Missing');

  await press(
    fields('assessment', mine.lab, { leftOut: [mine.ada] }),
    fields('assessment', mine.quiz, { leftOut: [mine.ada] }),
    fields('category', category, { here: false }),
    fields('competency', mine.competency, { here: false }),
  );
  const { page } = await same('left out, and things deleted');
  assert.ok(page.assessments.some(({ id }) => id === mine.lab) && !page.assessments.some(({ id }) => id === mine.quiz));
});

test('a quiz in Preview as a Student is open, waits or is back just when it is on the student’s phone', async () => {
  const { mine, app, parts, press, at, whose } = await open();
  const quiz = more =>
    fields('assessment', mine.quiz, {
      quiz: { tries: 2, counts: 'best', shows: 'answers', afterDue: 'keep', ...more },
    });
  await press(
    fields('class', mine.id, { studentPage: true, returns: 'on_return' }),
    fields('person', mine.adaPerson, { born: BORN.birthday }),
    quiz(),
  );
  const phone = await openPage(mine, mine.ada, BORN);
  const same = async when => {
    await app.send();
    const [told] = (await phone('quiz-list')).quizzes;
    const { writesOn, opensOn, hasOpenTry, mayAnswer } = quizStands(parts, whose, mine.quiz);
    const day = { writes_on: writesOn, opens_on: opensOn };
    assert.deepEqual(
      [day, hasOpenTry, mayAnswer],
      [{ writes_on: told.writes_on, opens_on: told.opens_on }, told.has_open_try, told.can_answer],
      when,
    );
    const isBack = !mayAnswer && quizBack(parts, whose, mine.quiz) !== null;
    assert.equal(isBack, (await phone('quiz-result', { assessment_id: mine.quiz })).returned, when);
    return isBack;
  };
  await same('not begun');
  await press([{ ...at(mine.quiz), part: 'writeOn', put: '2099-01-01' }]);
  await same('on a later day');
  await press([{ ...at(mine.quiz), part: 'writeOn', put: null }], quiz({ afterDue: 'until', openUntil: '2026-10-01' }));
  await same('closed');
  await press(quiz());
  await phone('quiz', { assessment_id: mine.quiz });
  await same('begun');
  const id = randomUUID();
  await server.addTry(mine, { id, student: mine.ada, place: 2, answers: {} });
  await press([
    { ...at(mine.quiz), part: 'quiz', put: { try: id, earned: 1, possible: 2, questions: {} } },
    { ...at(mine.quiz), part: 'score', put: { points: 1, outOf: null } },
  ]);
  await same('marked, not returned');
  await press([{ ...at(mine.quiz), part: 'return', put: true }]);
  assert.equal(await same('returned, with a try open'), false);
  await press(quiz({ afterDue: 'until', openUntil: '2026-10-01' }));
  assert.equal(await same('returned, and closed'), true);
});
