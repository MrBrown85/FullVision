// Saves, and who can see what: a quiz a student takes on their page, what they say of their feedback, and the forms they answer.
// The new database only. The rules are from docs/decisions/2026-12-08-quiz-corrections.md, student_submit's functions in
// migrations/ (a quiz tells nothing of right and wrong before its return; a form is answered once) and shared/constants.ts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { makeDatabase } from '../throwaway.mjs';
import { noteApp } from './note-app.mjs';
import { server } from './server.mjs';
import { openPage } from './student-app.mjs';
import { addClass, addTeacher, change, deviceFor, fields, level, undoOf } from './world.mjs';
import { workApp } from './work-app.mjs';

const BORN = { birthday: '2011-02-03' };
let stop = () => {};
let mine, laptop, page, quiz, first, second;
const press = (...edits) => laptop.send(edits.map(each => change(each)));
const SETTINGS = { tries: 1, counts: 'best', shows: 'answers', showsTotal: true, afterDue: 'keep' };
const settings = more => fields('assessment', mine.quiz, { quiz: { ...SETTINGS, ...more } });
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  laptop = deviceFor(mine.owner, mine);
  quiz = { assessment_id: mine.quiz };
  [first, second] = [randomUUID(), randomUUID()];
  await press(
    fields('class', mine.id, { studentPage: true, returns: 'on_return', reflect: true }),
    fields('person', mine.adaPerson, { born: BORN.birthday }),
    fields('person', mine.benPerson, { born: BORN.birthday }),
    settings({ corrections: 'half' }),
    question(first, { kind: 'short', prompt: 'Who?', answer: { answer: [WHO], why: 'She did.' } }),
    question(second, { kind: 'true_false', prompt: 'So?', position: 1, answer: { answer: true, why: null } }),
  );
  page = await openPage(mine, mine.ada, BORN);
});
const WHO = `Ada ${randomUUID()}`;
const question = (id, puts) => fields('question', id, { here: true, work: mine.quiz, points: 1, ...puts });
const save = (id, answer, more = {}) => page('quiz-save', { ...quiz, question_id: id, answer, ...more });
/** What a teacher's device finds of a student's tries. */
async function triesOf(student = mine.ada) {
  const device = await workApp(mine);
  return device.tries.of(mine.id, { student, work: mine.quiz });
}
/** Confirms the last try as marked so, and returns it. */
async function giveBack(result, student = mine.ada) {
  const cell = { student, work: mine.quiz };
  const sent = (await triesOf(student)).at(-1);
  const questions = { [first]: { earned: 0, result }, [second]: { earned: 1, result: 'right' } };
  await press([
    { ...cell, part: 'quiz', put: { try: sent.id, earned: 1, possible: 2, questions } },
    { ...cell, part: 'score', put: { points: 1, outOf: null } },
  ]);
  await press([{ ...cell, part: 'return', put: true }]);
}

test('each answer is kept as it is given, a sent quiz changes no more, and what was right is told only once it is returned', async () => {
  const opened = await page('quiz', quiz);
  assert.deepEqual(
    opened.questions.map(each => each.id),
    [first, second],
  );
  await save(first, ' Ben ');
  await save(second, false);
  await save(second, null);
  assert.equal((await save(first, 7)).error, 'bad_answer');
  assert.deepEqual((await page('quiz', quiz)).answers, { [first]: 'Ben' });
  const sent = await page('quiz-send', quiz);
  assert.deepEqual([sent.ok, sent.tries_left], [true, 0]);
  assert.deepEqual([(await save(first, 'Ada')).error, (await page('quiz-send', quiz)).error], ['sent', 'sent']);
  assert.equal((await page('quiz', { ...quiz, new_try: true })).error, 'no_tries_left');
  const [kept, ...more] = await triesOf();
  assert.deepEqual([kept.answers, Boolean(kept.sentAt), more], [{ [first]: 'Ben' }, true, []]);
  assert.deepEqual(await page('quiz-result', quiz).then(({ returned, questions }) => [returned, questions]), [
    false,
    undefined,
  ]);
  await giveBack('wrong');
  // To be corrected, it says which were wrong and not yet what was right.
  let back = await page('quiz-result', quiz);
  assert.deepEqual([back.returned, back.questions[0].result, back.questions[0].can_fix], [true, 'wrong', true]);
  assert.ok(!JSON.stringify(back).includes(WHO));
  assert.equal(
    (await page('quiz-fix', { ...quiz, fixes: [{ question_id: second, answer: true }] })).error,
    'not_fixable',
  );
  assert.equal(
    (await page('quiz-fix', { ...quiz, fixes: [{ question_id: first, answer: WHO, why: 'I misread.' }] })).ok,
    true,
  );
  await page('quiz-fix', { ...quiz, fixes: [{ question_id: first, answer: 'Cal' }] });
  back = await page('quiz-result', quiz);
  assert.deepEqual([back.questions[0].fix.answer, back.questions[0].can_fix], [WHO, false]);
  assert.ok(JSON.stringify(back).includes('She did.'));
  assert.equal((await triesOf())[0].fixes[first].answer, WHO);
  // Ben has his own, and hears nothing of hers.
  const ben = await openPage(mine, mine.ben, BORN);
  assert.ok(!JSON.stringify([await ben('quiz', quiz), await ben('quiz-result', quiz)]).includes(WHO));
});

test('with Corrections off nothing is corrected, and no one is told what was right while a classmate has it to write', async () => {
  await press(settings({}), [{ student: mine.ben, work: mine.quiz, part: 'writeOn', put: '2099-01-01' }]);
  await page('quiz', quiz);
  await page('quiz-send', quiz);
  await giveBack('wrong');
  const waiting = await page('quiz-result', quiz);
  assert.deepEqual([waiting.wait, JSON.stringify(waiting).includes(WHO)], [true, false]);
  assert.equal((await (await openPage(mine, mine.ben, BORN))('quiz', quiz)).quiz.closed, true);
  await press([{ student: mine.ben, work: mine.quiz, part: 'writeOn', put: null }]);
  const back = await page('quiz-result', quiz);
  assert.deepEqual([JSON.stringify(back).includes(WHO), back.corrections ?? null], [true, null]);
  assert.equal(
    (await page('quiz-fix', { ...quiz, fixes: [{ question_id: first, answer: WHO }] })).error,
    'not_fixable',
  );
});

test('a question changed after it was answered is named, and a teacher gives another try after it has closed', async () => {
  await page('quiz', quiz);
  await save(first, 'Ben');
  await press(fields('question', first, { points: 2 }));
  assert.deepEqual((await page('quiz', quiz)).changed, []);
  await press(fields('question', first, { prompt: 'Who was it?' }));
  assert.deepEqual((await page('quiz', quiz)).changed, [first]);
  assert.deepEqual((await save(first, 'Cal')).changed, []);
  await press(fields('assessment', mine.quiz, { due: '2026-12-01', quiz: { ...SETTINGS, afterDue: 'stop' } }));
  assert.deepEqual(
    [(await save(first, 'Ada')).error, (await page('quiz-send', quiz)).error],
    ['quiz_closed', 'quiz_closed'],
  );
  const device = await workApp(mine);
  const cell = { student: mine.ada, work: mine.quiz };
  device.tries.reopen(mine.id, cell);
  await device.app.send();
  assert.equal((await save(first, 'Ada')).ok, true);
  await press(fields('question', first, { prompt: 'Who was it, then?' }));
  // It uses up none of the quiz's tries.
  assert.equal((await page('quiz-send', quiz)).tries_left, 1);
  // The teacher is told of an answer the student gave before the question changed, but not of a change made since.
  await press(fields('question', second, { prompt: 'And where?' }));
  await device.app.send();
  const sent = device.tries.of(mine.id, cell).filter(({ sentAt }) => sentAt);
  assert.deepEqual(sent.at(-1).changed, [first]);
  // One more, empty, for a student who has sent theirs.
  await device.app.send();
  const given = device.tries.reopen(mine.id, cell);
  await device.app.send();
  // Undo takes it back while it is empty. Once the student has it open, it is theirs.
  assert.equal((await laptop.send([undoOf(given)])).outcomes[0].is, 'done');
  assert.equal((await page('quiz', { ...quiz, new_try: true })).error, 'quiz_closed');
  await device.app.send();
  const last = device.tries.reopen(mine.id, cell);
  await device.app.send();
  const again = await page('quiz', quiz);
  assert.equal((await laptop.send([undoOf(last)])).outcomes[0].is, 'refused');
  assert.deepEqual([again.try.number, again.can_answer, again.answers], [2, true, {}]);
  assert.deepEqual(
    (await triesOf()).map(each => each.answers),
    [{ [first]: 'Ada' }, {}],
  );
  // No device writes a student's answers, or takes a try away.
  for (const puts of [{ answers: {} }, { here: false }, { place: 3 }]) {
    const { outcomes } = await press(fields('try', (await triesOf())[0].id, puts));
    assert.equal(outcomes[0].is, 'refused');
  }
});

// save_quiz's own rule: kind_locked and choices_locked (migrations/2026120506_quiz_types.sql).
test('once an answer to it is sent, a question keeps its kind and its choices, so the answer is marked as it was given', async () => {
  const [north, south] = [randomUUID(), randomUUID()];
  const choices = [
    { id: north, text: 'North' },
    { id: south, text: 'South' },
  ];
  await press(fields('question', first, { kind: 'choice', choices, answer: { answer: [north] } }));
  await page('quiz', quiz);
  await save(first, [north]);
  await page('quiz-send', quiz);
  const other = { id: randomUUID(), text: 'East' };
  for (const puts of [{ kind: 'short', choices: null }, { isMultiple: true }, { choices: [other, choices[1]] }]) {
    const { outcomes } = await press(fields('question', first, puts));
    assert.equal(outcomes[0].is, 'refused');
  }
  // Reworded, moved and marked by another key, it is still the same question.
  const moved = [choices[1], { id: north, text: 'To the north' }];
  const { outcomes } = await press(fields('question', first, { choices: moved, answer: { answer: [south] } }));
  assert.equal(outcomes[0].is, 'done');
  const kept = (await workApp(mine)).things.read(mine.id, 'question', first);
  assert.deepEqual([kept.kind, kept.isMultiple, kept.choices], ['choice', false, moved]);
});

test('a question about feedback goes to the teacher once it is returned, is answered once, and is replied to', async () => {
  const lab = { assessment_id: mine.lab };
  const reflection = { makes_sense: 'not_sure', question: `Which graph? ${randomUUID()}` };
  await press([level(mine, mine.ada, 3)]);
  assert.equal((await page('reflect', { ...lab, reflection })).error, 'not_returned');
  await press([{ student: mine.ada, work: mine.lab, part: 'return', put: true }]);
  assert.equal((await page('reflect', { ...lab, reflection })).ok, true);
  const device = await noteApp(mine);
  await device.app.send();
  const cell = { student: mine.ada, work: mine.lab };
  const asked = device.feedback.of(mine.id, cell);
  assert.deepEqual([asked.question, asked.isWaiting], [reflection.question, true]);
  assert.equal((await page('reply', { ...lab, reply: { sense_now: 'yes', plan: 'Label it.' } })).error, 'not_answered');
  device.feedback.answer(mine.id, asked.id, 'The second one.');
  await device.app.send();
  const seen = async () => (await page('feedback')).assessments.find(each => each.id === mine.lab).reflection;
  assert.deepEqual([(await seen()).answer, (await seen()).answer_new], ['The second one.', true]);
  await page('answer-seen', { assessment_ids: [mine.lab] });
  assert.equal((await seen()).answer_new, false);
  assert.equal((await page('reflect', { ...lab, reflection })).error, 'already_answered');
  await page('reply', { ...lab, reply: { sense_now: 'yes', plan: 'Label it.' } });
  await device.app.send();
  const { makesSenseNow, plan } = device.feedback.of(mine.id, cell);
  assert.deepEqual([makesSenseNow, plan], [true, 'Label it.']);
});

test('a form is answered once while it is open, and what a student says of a Core Competency is with their others', async () => {
  const device = await noteApp(mine);
  const [likes, core] = [randomUUID(), randomUUID()];
  const { id } = device.forms.make(mine.id, {
    title: 'About Me',
    isOn: true,
    opens: '2099-01-01',
    questions: [
      { id: likes, words: 'What do you like?', kind: 'text' },
      { id: core, words: 'How are you?', kind: 'scale4', cores: ['COM'] },
    ],
  });
  const about = { student: mine.ada, term: 0 };
  device.progress.setSelf(mine.id, about, 'COM', { step: 1, words: 'Before.', goal: 'Speak up.' });
  device.progress.setSelf(mine.id, about, 'CT', { step: 2, words: 'Kept.', goal: '' });
  await device.app.send();
  const form = { questionnaire_id: id };
  const words = `Maps ${randomUUID()}`;
  const answers = { [likes]: words, [core]: { levels: { COM: 3 }, why: { COM: 'I speak up.' } } };
  assert.equal((await page('answer', { ...form, answers })).error, 'not_open_yet');
  device.forms.set(mine.id, id, { opens: null });
  await device.app.send();
  assert.equal((await page('answer', { ...form, answers: { [core]: { levels: { CT: 3 } } } })).error, 'invalid');
  assert.equal((await page('answer', { ...form, answers })).ok, true);
  assert.equal((await page('answer', { ...form, answers: { [likes]: 'Again.' } })).error, 'already_sent');
  await device.app.send();
  const [reply, ...more] = device.forms.replies(mine.id, id);
  assert.deepEqual([reply.student, reply.answers[likes].text, more], [mine.ada, words, []]);
  const { COM, CT } = device.progress.selfOf(mine.id, about);
  assert.deepEqual([COM.step, COM.words, COM.goal, CT.words], [3, 'I speak up.', 'Speak up.', 'Kept.']);
  assert.equal((await page('forms')).questionnaires[0].state, 'sent');
});
