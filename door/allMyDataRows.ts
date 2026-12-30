// What goes in Download All My Data's workbook (shared/all-my-data-sheets.ts), from the new layer: every class's students,
// grades and marks. It is the teacher's own record, so drafts are in it. What was written about students is in
// allMyDataSaid.ts.
import type { ClassRows, ExSource } from '../shared/all-my-data-sheets.ts';
import { ClassMissing } from '../shared/all-my-data-sheets.ts';
import { cellOf } from '../layer/grades/cell.ts';
import { averageText, columnAverage } from '../layer/grades/column.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { overallShown } from '../layer/grades/overall.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { readingsOn } from '../layer/grades/reading.ts';
import { NONE, pointsText, stepName, stepText } from '../layer/grades/words.ts';
import { text } from '../layer/reads.ts';
import { DIBELS_LEVELS } from '../shared/constants.ts';
import { coursePickerName, sortCoursesByBlock } from '../shared/data-courses-terms.ts';
import { displayName } from '../shared/data-utilities.ts';
import { bulletinRows, goalRows, labelOf, observationRows, quizSheets, reportRows } from './allMyDataSaid.ts';
import { askReaders } from './bulletinReaders.ts';
import { classGrades } from './classGrades.ts';
import { readHandouts } from './handouts.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toClassId, toStudentId } from './ids.ts';
import { bring, isHere } from './open.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';
import { markOn } from './separate.ts';
import { levelOnRow } from './studentRubrics.ts';
import { rowsByName } from './students.ts';

type Row = (string | number)[];
/** A class as its rows are read. */
export interface ClassIn {
  readonly classId: ClassId;
  readonly name: string;
  /** By last name. */
  readonly students: readonly { readonly id: StudentId; readonly name: string }[];
  /** The oldest first. */
  readonly work: readonly { readonly id: Piece['id']; readonly title: string; readonly date: string }[];
}

const classRow = (classId: ClassId) => layer().things.read(classId, 'class', classId);
/** "Science 9 Block A", and that it is archived. */
function nameOf(classId: ClassId): string {
  const row = classRow(classId);
  const own = (row && coursePickerName(row)) || 'Class';
  return row?.isArchived ? `${own} (Archived)` : own;
}
/** A sheet's tab holds 31 characters: the name comes before the word. */
const tabOf = (name: string): string => (name.length > 31 ? name.replace(/ \(Archived\)$/, '') : name);

const courseGrade = (grades: Grades, student: StudentId): string => {
  const shown = overallShown(grades, student).text;
  return shown === NONE ? '' : shown;
};

/** "8/10 (Late)", "Complete", "Missing". */
function cellText(grades: Grades, student: StudentId, piece: Piece): readonly [string, number] {
  const cell = cellOf(grades, student, piece);
  const marked = grades.mark(student, piece);
  const late = (said: string): string => (marked.status === 'late' ? `${said} (Late)`.trim() : said);
  switch (cell.kind) {
    case 'missing':
      return ['Missing', 1];
    case 'excused':
      return ['Excused', 0];
    case 'complete':
    case 'incomplete':
      return [late(cell.kind === 'complete' ? 'Complete' : 'Incomplete'), 0];
    case 'points':
      return [late(`${cell.text}/${pointsText(outOfFor(piece, marked))}`), cell.level];
    case 'level':
      return [late(cell.text), cell.level];
    case 'none': {
      const reading = readingsOn(grades, student, piece).at(-1);
      if (!reading) return [late(''), 0];
      const { label, tone } = DIBELS_LEVELS[reading.level];
      return [label, Number(tone.slice(1))];
    }
  }
}

function gridOf({ classId, name, students, work }: ClassIn, grades: Grades): ClassRows['grid'] {
  const { things } = layer();
  const pieces = work.flatMap(({ id }) => grades.of.work.find(piece => piece.id === id) ?? []);
  const categoryOf = (id: Piece['id']): string => {
    const own = layer().work.read(classId, id)?.category;
    return (own && things.read(classId, 'category', own)?.name) || 'No Category';
  };
  const row = (each: ClassIn['students'][number]) => {
    const cells = pieces.map(piece => cellText(grades, each.id, piece));
    return {
      cells: [each.name, courseGrade(grades, each.id), ...cells.map(([said]) => said)],
      levels: [0, 0, ...cells.map(([, level]) => level)],
    };
  };
  const hasBoth = students.length > 0 && work.length > 0;
  const ids = students.map(({ id }) => id);
  const averages = pieces.map(piece => averageText(grades.of, columnAverage(grades, ids, { piece })).replace(NONE, ''));
  return {
    tab: tabOf(name),
    className: name,
    dates: ['Date', classRow(classId)?.isArchived ? 'Archived' : '', ...work.map(({ date }) => date)],
    categories: ['Category', '', ...work.map(({ id }) => categoryOf(id))],
    header: ['Student', 'Course Grade', ...work.map(({ title }) => title)],
    rows: students.map(row),
    average: hasBoth ? ['Class Average', '', ...averages] : [],
  };
}

function summaryOf({ classId, name, students, work }: ClassIn, grades: Grades): Row[] {
  const count = (studentId: StudentId, status: string): number =>
    work.filter(({ id }) => markOn({ classId, studentId, assessmentId: id }).parts['status/']?.put === status).length;
  const { things } = layer();
  const gone = things.deleted(classId, 'student').flatMap(({ person }) => {
    const row = person && things.read(classId, 'person', person);
    return row ? [[name, displayName(row), '', '', '', 'Yes']] : [];
  });
  return [
    ...students.map(({ id, name: who }): Row => {
      return [name, who, courseGrade(grades, id), count(id, 'missing'), count(id, 'late'), ''];
    }),
    ...gone,
  ];
}

/** Each rubric row with a level or a comment, and each comment on the work or on a competency of it. */
function marksOf({ classId, name, students, work }: ClassIn, grades: Grades) {
  const { rubrics } = layer();
  const found = work.map(({ id, title, date }) => {
    const own = layer().work.read(classId, id)?.rubric;
    const rows = (own && rubrics.read(classId, own)?.rows) || [];
    const piece = grades.of.work.find(each => each.id === id);
    return students.map(({ id: studentId, name: who }) => {
      const parts = Object.values(markOn({ classId, studentId, assessmentId: id }).parts);
      const said = (part: string, row?: string): string =>
        text(parts.find(each => each.part === part && (each.criterion ?? each.competency) === row)?.put);
      const at = [name, title, date, who];
      const levels = rows.flatMap((row): Row[] => {
        const level = (piece && levelOnRow(grades, studentId, piece, row.origin)) ?? 0;
        const comment = [said('line', row.origin), said('own', row.origin)].filter(Boolean).join(' ');
        const beyond = said('beyond', row.origin);
        if (!(level > 0) && !comment && !beyond) return [];
        return [[...at, row.name, stepName(level), stepText(level), comment, beyond]];
      });
      const whole = [said('comment'), said('note')];
      const lines = parts.filter(({ part, competency }) => part === 'line' && competency);
      return {
        levels,
        comments: [
          ...(whole.some(Boolean) ? [[...at, '', ...whole]] : []),
          ...lines.map(({ competency = '', put }): Row => [
            ...at,
            labelOf(classId, competency) || competency,
            text(put),
            '',
          ]),
        ],
      };
    });
  });
  return {
    rubric: found.flatMap(each => each.flatMap(({ levels }) => levels)),
    feedback: found.flatMap(each => each.flatMap(({ comments }) => comments)),
  };
}

const KINDS = { pdf: 'Handout', html: 'Web Page', txt: 'Text File', epub: 'EPUB', link: 'Link' } as const;
const handoutRows = ({ classId, name, work }: ClassIn): Row[] =>
  work.flatMap(({ id, title }) =>
    readHandouts(classId, id).map(({ kind, title: called, url, pages, size }): Row => {
      const sizes = { pdf: `${pages} ${pages === 1 ? 'page' : 'pages'}`, link: url };
      return [name, title, KINDS[kind], called, kind === 'pdf' || kind === 'link' ? sizes[kind] : size];
    }),
  );

function classIn(classId: ClassId): ClassIn {
  const work = layer()
    .work.list(classId)
    .map(({ id, title, assigned }) => ({ id, title, date: assigned }));
  return {
    classId,
    name: nameOf(classId),
    students: rowsByName(classId, 'lastName').map(row => ({ id: toStudentId(row.id), name: displayName(row) })),
    work: work.sort((one, other) => one.date.localeCompare(other.date)),
  };
}

function rowsOf(classId: ClassId): ClassRows {
  const on = classIn(classId);
  const grades = classGrades(classId, null);
  if (!grades) throw new ClassMissing(classId);
  return {
    summary: summaryOf(on, grades),
    grid: gridOf(on, grades),
    ...marksOf(on, grades),
    observations: observationRows(on),
    ...reportRows(on),
    ...goalRows(on, grades),
    resources: handoutRows(on),
    ...bulletinRows(on),
    ...quizSheets(on),
  };
}

export const rowSource: ExSource = {
  classIds() {
    const all = layer().classes.read();
    const inUse = sortCoursesByBlock(all.filter(({ isArchived }) => !isArchived));
    return [...inUse, ...all.filter(({ isArchived }) => isArchived)].map(({ id }) => id);
  },
  className: cid => nameOf(toClassId(cid)),
  async read(cid) {
    const classId = toClassId(cid);
    await bring(classId).catch(() => undefined);
    if (!isHere(classId)) throw new ClassMissing(cid);
    // What others did since comes with the answer. With none, it is this device's copy.
    const isNow = await sendNow(classId).then(
      () => true,
      () => false,
    );
    return (await askReaders(classId)) && isNow;
  },
  rows: cid => rowsOf(toClassId(cid)),
  takesWork(cid) {
    const row = classRow(toClassId(cid));
    return Boolean(row?.studentPage && row.sendWork);
  },
  today: cid => (cid ? layer().today(toClassId(cid)) : new Date().toLocaleDateString('sv-SE')),
};
