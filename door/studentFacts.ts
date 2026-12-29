// What the comment engine is told of one student: their grades as their report has them, their attendance, habits and own
// words, and what the teacher picked for it.
import type { CbRead } from '../shared/comment-source.ts';
import { text } from '../layer/reads.ts';
import { madeAt } from '../layer/view.ts';
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { isInTerm, levelsByWork, reportBefore, startAndNow } from '../layer/grades/over-time.ts';
import { dayOfMoment } from './classClock.ts';
import { classGrades } from './classGrades.ts';
import { readTermShown } from './classes.ts';
import { headingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { reportGrades, termOf } from './reportGrades.ts';
import type { Reported } from './reportStandings.ts';
import { inOrder, standingsOf } from './reportStandings.ts';
import { markOn } from './separate.ts';
import { noteReturned } from './standing.ts';
import { attendanceOf } from './termAttendance.ts';
import { entriesOf } from './voiceEntries.ts';

interface Of extends Reported {
  readonly classId: ClassId;
  /** The teacher's own page: marks not yet returned count too. */
  readonly isAllMarks: boolean;
}

const DAY = 86_400_000;
const MARKS: ReadonlySet<string> = new Set(['level', 'points', 'complete', 'incomplete']);
const isMarked = ({ grades, student }: Pick<Of, 'grades' | 'student'>, piece: Piece): boolean =>
  MARKS.has(cellOf(grades, student, piece).kind);

/** In the class's own order. */
const piecesOf = ({ classId, grades }: Of): readonly Piece[] =>
  layer()
    .work.list(classId)
    .flatMap(({ id }) => grades.work.find(piece => piece.id === id) ?? []);

const titleOf = ({ classId }: Of, { id }: Piece): string => layer().work.read(classId, id)?.title ?? '';

/** Whether a piece is dated in the report's own term. With no terms, every piece is. */
function inTerm({ grades, report }: Of): (piece: Piece) => boolean {
  const term = grades.of.terms.find(({ number }) => number === report);
  return piece => !term || isInTerm(piece, term);
}

const byDay = <T extends { readonly d: string }>(rows: readonly T[]): T[] =>
  [...rows].sort((one, other) => one.d.localeCompare(other.d));

/** Rises and falls are measured from the last report where it had a level, else inside the term. */
function moveOf(of: Of, id: CompetencyId, then: number, level: number) {
  if (then > 0) return { start: then, now: level };
  const isIn = inTerm(of);
  const points = of.grades
    .evidence(of.student, id)
    .filter(({ piece, value }) => piece.date && isIn(piece) && value > 0)
    .map(({ piece, value }) => ({ day: Date.parse(piece.date) / DAY, value }));
  return startAndNow(points) ?? { start: 0, now: 0 };
}

function competenciesOf(of: Of): CbRead['comps'] {
  const { classId, grades, student, report } = of;
  const last = report === null ? null : reportBefore(grades.of, report);
  const before = last && grades.as({ until: last.ends });
  const isIn = inTerm(of);
  return inOrder(grades).flatMap(id => {
    const row = layer().things.read(classId, 'competency', id);
    const level = grades.competency(student, id);
    if (!row || !(level > 0)) return [];
    const then = before?.competency(student, id) ?? 0;
    const scores = levelsByWork(grades, student, id).flatMap(({ work, value }) => {
      const piece = grades.work.find(each => each.id === work);
      return piece && value > 0
        ? [{ score: { id: work, v: value, d: piece.date, title: titleOf(of, piece) }, d: piece.date, piece }]
        : [];
    });
    const ordered = byDay(scores);
    return {
      id,
      name: row.name || headingOf(row),
      bankId: row.bankId,
      scores: ordered.map(({ score }) => score),
      termScores: ordered.filter(({ d, piece }) => d && isIn(piece)).map(({ score }) => score),
      ...moveOf(of, id, then, level),
      since: last && then > 0 ? `Report ${last.number}` : '',
      level,
      iCans: row.iCan.map(each => each.trim()).filter(Boolean),
    };
  });
}

/** The percent printed beside a piece. Null for a level given with no rubric, which has none of its own. */
function percentOn({ grades, student }: Of, piece: Piece): number | null {
  if (piece.scoring === 'points') return grades.percentOf(student, [piece]);
  const cell = piece.rubric ? cellOf(grades, student, piece) : null;
  return cell?.kind === 'level' ? cell.percent : null;
}

function workOf(of: Of): CbRead['work'] {
  const { classId, grades, student, isAllMarks } = of;
  return piecesOf(of).flatMap(piece => {
    const v = piece.scoring === 'complete' ? null : grades.levelOn(student, piece);
    if (!v) return [];
    const cell = { classId, studentId: student, assessmentId: piece.id };
    const note = isAllMarks ? text(markOn(cell).parts['note/']?.put) : noteReturned(cell);
    return { id: piece.id, title: titleOf(of, piece), d: piece.date, v, pct: percentOn(of, piece), note };
  });
}

type Record = Pick<CbRead, 'record' | 'notIn' | 'missingOutsideTerm' | 'pieces' | 'termPieces'>;
function recordOf(of: Of): Record {
  const { grades, student } = of;
  const isIn = inTerm(of);
  const all = piecesOf(of);
  const missing = all.filter(piece => grades.mark(student, piece).status === 'missing');
  const handed = all.filter(piece => isMarked(of, piece));
  const scored = handed.flatMap(piece => {
    const pct = piece.date ? grades.percentOf(student, [piece]) : null;
    return pct === null ? [] : [{ piece, d: piece.date, row: { id: piece.id, d: piece.date, pct } }];
  });
  return {
    record: {
      total: missing.length + handed.length,
      handed: handed.length,
      late: handed.filter(piece => grades.mark(student, piece).status === 'late').length,
      missing: missing.length,
    },
    notIn: missing.map(piece => ({ title: titleOf(of, piece), d: piece.date })),
    missingOutsideTerm: missing.filter(piece => !isIn(piece)).length,
    pieces: byDay(scored).map(({ row }) => row),
    termPieces: byDay(scored.filter(({ piece }) => isIn(piece))).map(({ row }) => row),
  };
}

const marksIn = new WeakMap<Grades, ReadonlySet<Piece>>();
/** The work anyone in the class has a mark on. */
function markedByAnyone({ classId, grades }: Of): ReadonlySet<Piece> {
  const ids = layer()
    .students.list(classId)
    .map(({ id }) => id);
  const had = marksIn.get(grades);
  const found = had ?? new Set(grades.work.filter(piece => ids.some(student => isMarked({ grades, student }, piece))));
  marksIn.set(grades, found);
  return found;
}

function markedOf(of: Of): CbRead['marked'] {
  const all = [...markedByAnyone(of)].filter(piece => of.grades.mark(of.student, piece).status !== 'excused');
  return { mine: all.filter(piece => isMarked(of, piece)).length, all: all.length };
}

function confidenceOf({ classId, grades, student }: Of): CbRead['confidence'] {
  const { progress, things } = layer();
  return inOrder(grades)
    .flatMap(id => {
      const row = things.read(classId, 'competency', id);
      const c = progress.read(classId, { student, competency: id }).said?.confidence ?? 0;
      return row && c > 0 ? [{ id, name: headingOf(row), c }] : [];
    })
    .sort((one, other) => other.c - one.c);
}

/** The day a student was put in the class. '' when it isn't known, as for one just added. */
export function joinedOn(classId: ClassId, student: StudentId): string {
  const at = madeAt(layer().changes.read(classId, `student/${student}`));
  return at ? dayOfMoment(classId, at) : '';
}

/** What the teacher saved for this report. */
function savedOf({ classId, student, report }: Of) {
  if (report === null) return null;
  const { reports } = layer();
  const { basis, deadline, piece, habits } = reports.read(classId, { student, report });
  const { absences, lates } = attendanceOf({ classId, studentId: student, report });
  return {
    basis,
    deadline: deadline ?? '',
    piece,
    habits: Object.fromEntries(Object.entries(habits).flatMap(([key, rating]) => (rating ? [[key, rating]] : []))),
    attendance: {
      absences: absences.total,
      lates: lates.total,
      absencesThisTerm: absences.isUnknown ? absences.total : absences.thisTerm,
      latesThisTerm: lates.isUnknown ? lates.total : lates.thisTerm,
    },
  };
}

const NO_ATTENDANCE = { absences: null, lates: null };

function readOf(of: Of): CbRead {
  const { classId, grades, student, report } = of;
  const { style, terms } = grades.of;
  const saved = savedOf(of);
  const last = report === null ? null : reportBefore(grades.of, report);
  const names = layer().things.read(classId, 'class', classId)?.terms ?? [];
  const { percent, letter } = grades.course(student);
  const focus = standingsOf(of).focus?.id ?? null;
  const joined = layer()
    .students.list(classId)
    .map(({ id }) => joinedOn(classId, id))
    .filter(Boolean)
    .sort((one, other) => one.localeCompare(other));
  return {
    comps: competenciesOf(of),
    work: workOf(of),
    ...recordOf(of),
    lastReport: last && {
      label: names.find(({ number }) => number === last.number)?.name || `Report ${last.number}`,
      endsOn: last.ends,
    },
    entries: entriesOf(classId, student),
    confidence: confidenceOf(of),
    overall: grades.overall(student),
    letter: style === 'proficiency' || percent === null || letter === null ? null : { letter, percent },
    basis: style === 'proficiency' ? 'grade' : (saved?.basis ?? 'grade'),
    ieDeadline: saved?.deadline ?? '',
    marked: markedOf(of),
    defaultFocusId: focus,
    focusId: focus,
    bestPickId: saved?.piece ?? null,
    strengthPickId: null,
    attendance: saved?.attendance ?? NO_ATTENDANCE,
    habits: saved?.habits ?? {},
    classStart: joined[0] ?? '',
    termStart: terms.find(({ number }) => number === report)?.starts ?? '',
  };
}

const NOTHING: CbRead = {
  comps: [],
  work: [],
  record: { total: 0, handed: 0, late: 0, missing: 0 },
  notIn: [],
  missingOutsideTerm: 0,
  pieces: [],
  termPieces: [],
  lastReport: null,
  entries: [],
  confidence: [],
  overall: 0,
  letter: null,
  basis: 'grade',
  ieDeadline: '',
  marked: { mine: 0, all: 0 },
  defaultFocusId: null,
  focusId: null,
  bestPickId: null,
  strengthPickId: null,
  attendance: NO_ATTENDANCE,
  habits: {},
  classStart: '',
  termStart: '',
};

/** `report`: returned grades, as of its last day. Null: every mark there is now, for the teacher's own page. */
export function studentRead(classId: ClassId, student: StudentId, report: number | null): CbRead {
  const grades = report === null ? classGrades(classId) : reportGrades(classId, report);
  const { reports } = layer();
  const basisOf = (number: number) => reports.read(classId, { student, report: number }).basis;
  const term = report === null ? readTermShown(classId) : (termOf(classId, report)?.number ?? null);
  return grades ? readOf({ classId, grades, student, report: term, basisOf, isAllMarks: report === null }) : NOTHING;
}
