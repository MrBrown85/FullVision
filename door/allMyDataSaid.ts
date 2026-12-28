// What was written about each student, and to them, for Download All My Data's workbook: observations, reports, reflections,
// goals, levels set by hand, bulletins and quizzes. A quiz's right answers are here, as they are on the teacher's own page.
import type { Fields } from '../data-api/check.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import { questionsOf, wordsOf } from '../data-api/quizMarks.ts';
import type { ClassRows } from '../shared/all-my-data-sheets.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { levelText, NONE } from '../layer/grades/words.ts';
import { BULLETIN_REACTIONS, reactionWord } from '../shared/bulletin-reactions.ts';
import { CORE_COMPETENCIES, OBS_SENTIMENTS } from '../shared/constants.ts';
import { WORK_HABIT_NAMES } from '../shared/work-habits.ts';
import type { ClassIn } from './allMyDataRows.ts';
import { readAudience, seenBy } from './bulletinReaders.ts';
import { dayOfMoment } from './classClock.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { modelOf } from './quizModel.ts';
import { storedTerms } from './storedTerms.ts';
import { entriesOf } from './voiceEntries.ts';

type Row = (string | number)[];
const dayAt = (classId: ClassId, at: string | null): string => (at ? dayOfMoment(classId, at) : '');
const words = (all: readonly (string | false | null | undefined)[], between: string): string =>
  all.filter(Boolean).join(between);

/** "PC1 Planning" */
export function labelOf(classId: ClassId, id: string | null): string {
  const own = layer()
    .things.list(classId, 'competency')
    .find(each => each.id === id);
  return own ? words([own.code, own.name || headingOf(own)], ' ') : '';
}

/** The oldest first. */
export const observationRows = ({ classId, name, students, work }: ClassIn): Row[] =>
  [...layer().observations.list(classId)].reverse().flatMap(own => {
    const who = students.find(({ id }) => id === own.student);
    if (!who) return [];
    const type = own.type ? OBS_SENTIMENTS[own.type].label : '';
    const from = own.context === 'reflection' && 'From a reflection. Not used in reports.';
    const on = work.find(({ id }) => id === own.work)?.title ?? '';
    const day = own.day ?? dayAt(classId, own.written);
    return [[day, name, who.name, words([type, from], ' · '), on, labelOf(classId, own.competency), own.words]];
  });

/* ── Reports, and what students sent ──────────────────────────── */

const HABITS: Readonly<Record<number, string>> = {
  1: 'Rarely',
  2: 'Sometimes',
  3: 'Usually',
  4: 'Consistently',
  5: 'Not Seen',
};
const habitWords = (habits: Readonly<Record<string, number | null>>): string =>
  words(
    Object.entries(habits).map(([key, rating]) => {
      const said = HABITS[rating ?? 0];
      return said && `${WORK_HABIT_NAMES[key] ?? key}: ${said}`;
    }),
    '; ',
  );

const coreName = (id: string): string => CORE_COMPETENCIES.find(each => each.id === id)?.label ?? id;

/** The words, a number, a picked list, or a step for each Core Competency. */
function answerText(given: Fields): string {
  const { text, num, json } = given;
  if (textOf(text).trim()) return textOf(text).trim();
  if (numberOf(num) !== null) return String(numberOf(num));
  if (Array.isArray(json)) return words(json.map(textOf), ', ');
  const { levels, why, ...rest } = fieldsOf(json);
  if (!levels)
    return words(
      Object.entries(rest).map(([key, put]) => `${key}: ${textOf(put)}`),
      '; ',
    );
  const reasons = fieldsOf(why);
  const steps = Object.entries(fieldsOf(levels)).map(([core, step]) => {
    const reason = textOf(reasons[core]);
    return `${coreName(core)}: ${String(step)}${reason && ` (${reason})`}`;
  });
  return words(steps, '; ');
}

export function reportRows({ classId, name, students }: ClassIn): Pick<ClassRows, 'reports' | 'questionnaires'> {
  const terms = storedTerms(classId);
  const termOf = (report: number): string => terms.find(each => each.ordinal === report)?.label || `Term ${report}`;
  const reports = students.flatMap(({ id, name: who }) =>
    layer()
      .reports.of(classId, id)
      .flatMap(({ report, words: comment, habits, absences, lates, approvedAt }): Row[] => {
        const rated = habitWords(habits);
        if (!comment && !rated && absences === null && lates === null) return [];
        return [[name, termOf(report), who, comment, rated, absences ?? '', lates ?? '', approvedAt ? 'Yes' : '']];
      }),
  );
  const questionnaires = students.flatMap(({ id, name: who }) =>
    entriesOf(classId, id)
      .reverse()
      .flatMap(({ title, at, items }) =>
        items.flatMap(({ q, v }): Row[] => {
          const answer = answerText(fieldsOf(v));
          return answer
            ? [[name, who, textOf(title), dayAt(classId, textOf(at)), textOf(fieldsOf(q)['prompt']), answer]]
            : [];
        }),
      ),
  );
  return { reports, questionnaires };
}

export function goalRows({ classId, name, students }: ClassIn, grades: Grades): Pick<ClassRows, 'goals' | 'overrides'> {
  const { progress, things } = layer();
  const all = students.flatMap(({ id, name: who }) =>
    things.list(classId, 'competency').map(own => {
      const { goal, said, level } = progress.read(classId, { student: id, competency: own.id });
      return { who, area: shortHeadingOf(own), goal, said, level, worked: grades.workedOut(id, own.id) };
    }),
  );
  const shown = (value: number | null): string => levelText(grades.of, value ?? 0).replace(NONE, '');
  return {
    goals: all.flatMap(({ who, area, goal, said }): Row[] => [
      ...(goal ? [[name, who, dayAt(classId, goal.at), 'Goal', area, goal.words, '']] : []),
      ...(said && (said.words || said.confidence)
        ? [[name, who, dayAt(classId, said.at), 'Reflection', area, said.words, said.confidence || '']]
        : []),
    ]),
    overrides: all.flatMap(({ who, area, level, worked }): Row[] =>
      level ? [[name, who, area, shown(level.level), shown(worked), level.reason, dayAt(classId, level.at)]] : [],
    ),
  };
}

/* ── Bulletins ────────────────────────────────────────────────── */

const reactionName = (said: string | null): string =>
  BULLETIN_REACTIONS.find(({ id }) => id === reactionWord(said))?.name ?? '';

/** The oldest first. Its files are named here, and are not in the file. */
export function bulletinRows(on: ClassIn): Pick<ClassRows, 'bulletins' | 'bulletinMarks'> {
  const { classId, name, students } = on;
  const posted = layer()
    .bulletins.list(classId)
    .filter(({ isPosted }) => isPosted)
    .reverse();
  const audience = readAudience(classId);
  const readersOf = (id: (typeof posted)[number]['id']) => (audience ? seenBy(audience, id) : []);
  return {
    bulletins: posted.map(({ id, kind, words: said, link, linkTitle, files, isPinned, postedAt }): Row => {
      const named = link && linkTitle ? `${linkTitle} (${link})` : (link ?? '');
      const seen = `${readersOf(id).length} of ${audience?.canSee.length ?? 0}`;
      const day = dayAt(classId, postedAt);
      const called = kind === 'reminder' ? 'Reminder' : 'Announcement';
      return [
        name,
        day,
        called,
        said,
        named,
        words(
          files.map(file => file.name),
          '; ',
        ),
        isPinned ? 'Yes' : '',
        seen,
      ];
    }),
    bulletinMarks: posted.flatMap(({ id, words: said, postedAt }) => {
      const readers = readersOf(id);
      return students.flatMap(({ id: student, name: who }): Row[] => {
        const reader = readers.find(each => each.student === student);
        return reader ? [[name, dayAt(classId, postedAt), said, who, 'Yes', reactionName(reader.reaction)]] : [];
      });
    }),
  };
}

/* ── Quizzes ──────────────────────────────────────────────────── */

const KINDS: Readonly<Record<string, string>> = {
  choice: 'Choice',
  true_false: 'True or False',
  number: 'Number',
  text: 'Text',
  short: 'Short Answer',
  blanks: 'Fill in the Blanks',
  match: 'Matching',
  order: 'Ordering',
};
const RESULTS: Readonly<Record<string, string>> = {
  right: 'Right',
  partly: 'Partly Right',
  wrong: 'Not Right',
  waiting: 'Not Assessed Yet',
};

function questionRow(classId: ClassId, own: readonly string[], question: Fields, place: number): Row {
  const { answer, tolerance, why } = fieldsOf(question['key']);
  const isText = question['kind'] === 'short';
  return [
    ...own,
    place + 1,
    KINDS[textOf(question['kind'])] ?? '',
    textOf(question['prompt']),
    words(
      listOf(question['choices']).map(choice => textOf(fieldsOf(choice)['text'])),
      '; ',
    ),
    numberOf(question['points']) ?? 0,
    labelOf(classId, textOf(question['tag_id'])) || 'Counts Toward No Competency',
    isText ? words(listOf(answer).map(textOf), '; ') : wordsOf(question, answer ?? null),
    numberOf(tolerance) ?? '',
    textOf(why),
  ];
}

/** One student's answers, with the points and result that were confirmed. */
function answerRows(classId: ClassId, own: readonly string[], questions: readonly Fields[], student: Fields): Row[] {
  const { attempt_id: confirmed, marked } = fieldsOf(student['confirmed']);
  const total = fieldsOf(marked);
  return listOf(fieldsOf(student['row'])['tries'])
    .map(fieldsOf)
    .flatMap(sent => {
      const isConfirmed = sent['attempt_id'] === confirmed;
      const marks = isConfirmed ? fieldsOf(total['questions']) : {};
      const notes = listOf(sent['reviews']).map(fieldsOf);
      return listOf(sent['answers'])
        .map(fieldsOf)
        .flatMap((given): Row[] => {
          const place = questions.findIndex(({ id }) => id === given['question_id']);
          const question = questions[place];
          if (!question) return [];
          const { earned, result } = fieldsOf(marks[textOf(question['id'])]);
          const note = notes.find(each => each['question_id'] === question['id']);
          return [
            [
              ...own,
              textOf(student['name']),
              Number(sent['try']),
              dayAt(classId, textOf(sent['started_at'])),
              dayAt(classId, textOf(sent['sent_at'])),
              place + 1,
              textOf(question['prompt']),
              wordsOf(question, given['answer']),
              numberOf(earned) ?? numberOf(given['given_points']) ?? '',
              RESULTS[textOf(result)] ?? '',
              textOf(note?.['note']),
              isConfirmed ? `${String(total['earned'])} of ${String(total['possible'])}` : '',
            ],
          ];
        });
    });
}

export function quizSheets({ classId, name, work }: ClassIn): Pick<ClassRows, 'quizRows' | 'quizAnswerRows'> {
  const all = work.flatMap(({ id, title }) => {
    const model = modelOf(classId, id);
    if (!model) return [];
    const [own, questions] = [[name, title], questionsOf(model)];
    return [
      {
        questions: questions.map((question, place) => questionRow(classId, own, question, place)),
        answers: listOf(model['students']).flatMap(each => answerRows(classId, own, questions, fieldsOf(each))),
      },
    ];
  });
  return {
    quizRows: all.flatMap(({ questions }) => questions),
    quizAnswerRows: all.flatMap(({ answers }) => answers),
  };
}
