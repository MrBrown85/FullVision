/**
 * The made-up classes of tests/fixtures/old-answers/all-my-data.json, told to the new data layer (data-api/) as
 * kept-file-class.js tells them to today's, with a stand-in for the server as Demo Mode has.
 */
import { classOf, openAll, TEACHER } from './kept-quiz-door.js';
import { at } from './kept-file-class.js';
import { sendNow, startSending, stopSending } from '../../data-api/sending.ts';
import { standFor } from '../../data-api/session.ts';
import { progressIdOf } from '../../layer/progress.ts';
import { reportIdOf } from '../../layer/reports.ts';

const thing = (kind, id, fields, more) => ({ thing: kind, id, fields, ...more });

const settings = ({ name, block, isArchived, sendWork, terms = [] }) => ({
  ...{ name, block, isArchived: Boolean(isArchived), sendWork: Boolean(sendWork) },
  terms: terms.map(([number, term, starts, ends]) => ({ number, name: term, starts, ends })),
});

const rubricOf = ({ id: rubric, name, rows }, position) => [
  thing('rubric', rubric, { name, position }),
  ...rows.map(([id, title, competencies], at) =>
    thing('criterion', id, { rubric, name: title, competencies, position: at }),
  ),
];

const withdrawnOf = ([id, firstName, lastName]) => [
  thing('person', `person-${id}`, { firstName, lastName }),
  thing('student', id, { person: `person-${id}`, position: 9 }, { goneAt: at('2026-10-01') }),
];

const progressOf = ({ student, competency, goal, said, level }) =>
  thing('progress', progressIdOf({ student, competency }), {
    ...{ student, competency },
    ...(goal && { goal: { words: goal[0], at: at(goal[1]) } }),
    ...(said && { said: { words: said[0], confidence: said[1], at: at(said[2]) } }),
    ...(level && { level: { level: level[0], reason: level[1], at: at(level[2]) } }),
  });

const reportOf = ({ student, report, words, habits, absences, lates, approved }) =>
  thing('report', reportIdOf({ student, report }), {
    ...{ student, report, words, ...habits, absences, lates },
    ...(approved && { approved: { at: at(approved), words } }),
  });

const formOf = ({ id: form, title, asks, replies }) => [
  thing('form', form, { title, kind: 'custom', isOn: true }),
  ...asks.map(([id, words, kind = 'text'], position) => thing('ask', id, { form, words, kind, position })),
  ...replies.map(([student, day, answers]) =>
    thing('reply', `${form}-${student}`, { form, student, answers, sentAt: at(day) }),
  ),
];

const bulletinOf = ({ id, kind, words, link: [link, linkTitle] = [], isPinned, day }) =>
  thing(
    'bulletin',
    id,
    { kind, words, link, linkTitle, isPinned: !!isPinned, reactionsOn: true, postedAt: at(day) },
    { madeAt: at(day) },
  );

function moreOf(told) {
  const { categories = [], rubrics = [], withdrawn = [], observations = [], links = [] } = told;
  return [
    ...categories.map(([id, name, weight], position) => thing('category', id, { name, weight, position })),
    ...rubrics.flatMap(rubricOf),
    ...withdrawn.flatMap(withdrawnOf),
    ...observations.map(({ day, ...said }, index) =>
      thing('observation', `o${index}`, { ...said, day }, { madeAt: at(day) }),
    ),
    ...(told.progress ?? []).map(progressOf),
    ...(told.reports ?? []).map(reportOf),
    ...(told.forms ?? []).flatMap(formOf),
    ...(told.bulletins ?? []).map(bulletinOf),
    ...links.map(({ work, title, url }, position) =>
      thing('file', `link-${position}`, { work, title, url, kind: 'link', position, arrivedAt: at('2026-10-01') }),
    ),
  ];
}

function markOf(told, { student, work, parts }) {
  const {
    comment,
    note,
    lines = {},
    beyond = {},
  } = told.marks.find(mark => mark.student === student && mark.work === work) ?? {};
  const { rubric } = told.work.find(({ id }) => id === work);
  const on = row => ({ [rubric ? 'criterion' : 'competency']: row });
  const said = (part, rows) => Object.entries(rows).map(([row, put]) => ({ part, ...on(row), put }));
  return {
    ...{ student, work },
    parts: [
      ...parts.map(({ competency, ...held }) => ({ ...held, ...(competency && on(competency)) })),
      ...(comment ? [{ part: 'comment', put: comment }] : []),
      ...(note ? [{ part: 'note', put: note }] : []),
      ...said('line', lines),
      ...said('beyond', beyond),
    ],
  };
}

function wholeOf(told) {
  const { things, marks } = classOf(told);
  const extra = {
    class: () => settings(told),
    assessment: id => {
      const { category, rubric } = told.work.find(piece => piece.id === id);
      return { ...(category && { category }), ...(rubric && { rubric }) };
    },
  };
  return {
    things: [
      ...things.map(row =>
        extra[row.thing] ? { ...row, fields: { ...row.fields, ...extra[row.thing](row.id) } } : row,
      ),
      ...moreOf(told),
    ],
    marks: marks.map(mark => markOf(told, mark)),
  };
}

/** Opens them, and answers with what stops the sending. */
export async function openFileClassesOnDoor(classes) {
  const server = await openAll(classes.map(told => [told.id, wholeOf(told)]));
  for (const { id, bulletins = [] } of classes)
    for (const { id: bulletin, seen } of bulletins)
      for (const [student, reaction] of seen) server.see(id, { bulletin, student, reaction });
  const answers = {
    exchange: ({ p_class, p_device, p_since, p_changes }) =>
      server.exchange({ device: p_device, classId: p_class, since: p_since, changes: p_changes }),
    bulletin_readers: ({ p_class, p_bulletins }) => server.readers(p_class, p_bulletins),
    class_cards: async () => [],
  };
  standFor({ teacher: TEACHER, ask: async (name, asks) => answers[name]?.(asks) ?? null });
  startSending();
  await sendNow();
  return stopSending;
}
