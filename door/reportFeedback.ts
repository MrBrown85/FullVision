// The cards that print after a report: each piece's rubric and written feedback as they were returned, and the term's
// observations. A family reads all of it, so a draft, a private observation and a transcript the teacher made are left out.
import { fieldsOf, numberOf } from '../data-api/check.ts';
import { linesOf } from '../data-api/transcriptMaker.ts';
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { gradeOn, groupForStudents } from '../layer/grades/overall.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { percentText, pointsText, stepName } from '../layer/grades/words.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { kept } from './changes.ts';
import { keyOf } from './classGrades.ts';
import { isPrivate, readClassObservations } from './classObservations.ts';
import { headingOf } from './competencyNames.ts';
import type { ClassId, StudentId, AssessmentId, ObservationId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { wordsFor } from './levelWording.ts';
import type { Marking, MarkingRow } from './marking.ts';
import { readMarking } from './marking.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { rawRecording } from './recorded.ts';
import { readMoments } from './recordings.ts';
import { reportGrades, termOf } from './reportGrades.ts';
import { rubricOf } from './rubricOf.ts';
import type { Marked } from './sheetMarks.ts';
import { commentsOn, feedbackOf, handed, statusOf } from './sheetMarks.ts';
import { draftsAmong } from './waiting.ts';

interface FeedbackCheck {
  readonly words: string;
  readonly isTicked: boolean;
}

interface FeedbackLevel {
  readonly words: string;
  readonly checks: readonly FeedbackCheck[];
  readonly isChosen: boolean;
}

export interface FeedbackRow {
  readonly name: string;
  /** Under the rubric's own levels, in their order. */
  readonly levels: readonly FeedbackLevel[];
  /** "+" or "−" on the level chosen. */
  readonly plusMinus: '' | '+' | '−';
  /** "Proficient +", for a single-point rubric. '' for none. */
  readonly levelName: string;
  readonly comment: string;
  readonly wentBeyond: string;
  /** What Proficient asks, on a single-point rubric. */
  readonly standard: string;
}

export interface FeedbackRubric {
  readonly name: string;
  /** One standard, with what to work on and what went beyond it. */
  readonly isSinglePoint: boolean;
  /** "Emerging", or a rubric's own "5 Proficient". */
  readonly levels: readonly string[];
  readonly rows: readonly FeedbackRow[];
}

interface Said {
  /** "1:05" */
  readonly at: string;
  readonly words: string;
  readonly about: string;
}

interface FeedbackRecording {
  /** "Recording · 8:57 · 3 Parts" */
  readonly line: string;
  readonly comments: readonly Said[];
  /** Only one the students handed in. */
  readonly transcript: readonly Said[];
}

export interface FeedbackPiece {
  readonly id: AssessmentId;
  readonly title: string;
  readonly category: string;
  /** YYYY-MM-DD, '' when undated. */
  readonly day: string;
  readonly kind: 'rubric' | 'points' | 'complete';
  /** The class's way: "Proficient", "B 80%" or "Proficient · B 80%". '' with no mark, and for Missing or Excused. */
  readonly grade: string;
  readonly status: '' | 'Late' | 'Missing' | 'Excused';
  /** The Overall Comment, a paragraph each. */
  readonly comment: readonly string[];
  readonly rubric: FeedbackRubric | null;
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
  readonly isComplete: boolean | null;
  readonly recording: FeedbackRecording | null;
}

export interface FeedbackObservation {
  readonly id: ObservationId;
  readonly day: string;
  readonly text: string;
  readonly tags: readonly string[];
}

export interface ReportFeedback {
  /** Oldest first. Only work scored on the teacher's own rubric, or with something written. */
  readonly pieces: readonly FeedbackPiece[];
  /** The term's, oldest first. */
  readonly observations: readonly FeedbackObservation[];
}

/** One student's work, as they have been given it. */
interface Given {
  readonly cell: Cell;
  readonly grades: Grades;
  readonly piece: Piece;
  readonly marked: Marked['marked'];
  readonly parts: ReturnType<typeof handed>;
}

const PROFICIENT = 3;

function rowOf({ cell, marked, parts }: Given, marking: Marking, row: MarkingRow): FeedbackRow {
  const { classId, assessmentId } = cell;
  const given = marked.levels.get(keyOf(row.id));
  const sign = given?.sign ?? 0;
  const key = given ? RubricScale.fromStored(rubricOf(classId, assessmentId), given.level, given.kept) : 0;
  const isTicked = (id: string): boolean =>
    parts.some(({ part, checkbox, put }) => part === 'tick' && put === true && checkbox === id);
  const words = marking.kind === 'competencies' ? wordsFor(classId, toLinkedTagId(row.id)) : null;
  const { comment, beyond } = commentsOn(parts, keyOf(row.id));
  return {
    name: row.name,
    levels: row.levels.map(each => ({
      words: words ? (words[each.key] ?? '') : each.words,
      checks:
        marking.kind === 'advanced'
          ? each.checks.map(check => ({ words: check.words, isTicked: isTicked(check.id) }))
          : [],
      isChosen: key === each.key,
    })),
    plusMinus: marking.hasOwnLevels || !sign ? '' : sign > 0 ? '+' : '−',
    levelName: given ? stepName(given.value) : '',
    standard: row.levels.find(each => each.key === PROFICIENT)?.words ?? '',
    comment: comment.trim(),
    wentBeyond: marking.kind === 'singlePoint' ? beyond.trim() : '',
  };
}

function rubricOn(given: Given, marking: Marking): FeedbackRubric {
  const { classId, assessmentId } = given.cell;
  const rubric = rubricOf(classId, assessmentId);
  const isOverall = marking.kind === 'competencies' && !marking.takesComments;
  return {
    name: marking.name || (isOverall ? 'General Rubric' : 'Competency Rubric'),
    isSinglePoint: marking.kind === 'singlePoint',
    levels: marking.levels.map(({ key, name }) => (marking.hasOwnLevels ? RubricScale.label(rubric, key) : name)),
    rows: marking.rows.map(row => rowOf(given, marking, row)),
  };
}

/** What the student page would show of it: no comment at its time while Students See Your Mark Up is off, the piece is
    Missing, or a newer mark still waits. */
function recordingOf({ cell }: Given, isOff: boolean): FeedbackPiece['recording'] {
  const raw = rawRecording(cell);
  if (!raw?.parts.length) return null;
  const { classId, studentId, assessmentId } = cell;
  const names = new Map(rubricOf(classId, assessmentId)?.rows.map(({ id, name }) => [id, name]));
  const said = (at: number, text: string, about = '') => ({ at: RecordingModel.fmt(at), words: text.trim(), about });
  const isShown =
    layer().work.read(classId, assessmentId)?.showsMarkup &&
    !isOff &&
    !draftsAmong(classId, assessmentId, [studentId]).length;
  const moments = isShown ? readMoments(classId, raw.owner, assessmentId) : [];
  const lines = linesOf(fieldsOf(raw.sent.recording)['transcript']) ?? [];
  const total: unknown = RecordingModel.total([...raw.parts]);
  const length = RecordingModel.fmt(numberOf(total) ?? 0);
  return {
    line: `Recording · ${length} · ${raw.parts.length} ${raw.parts.length === 1 ? 'Part' : 'Parts'}`,
    comments: moments
      .filter(({ text }) => text.trim())
      .map(({ at, text, rowId }) => said(at, text, (rowId && names.get(rowId)) || '')),
    transcript: lines
      .filter(({ text }) => text.trim())
      .sort((one, other) => one.at - other.at)
      .map(({ at, text }) => said(at, text)),
  };
}

function gradeOf({ grades, piece, cell: { studentId } }: Given): string {
  const { kind } = cellOf(grades, studentId, piece);
  if (kind === 'complete') return 'Complete';
  if (kind === 'incomplete') return 'Incomplete';
  return kind === 'points' || kind === 'level' ? groupForStudents(grades, gradeOn(grades, studentId, [piece])) : '';
}

type Score = Pick<FeedbackPiece, 'score' | 'outOf' | 'percent' | 'isComplete'>;

function scoreOf({ piece, marked }: Given, isOff: boolean): Score {
  const score = isOff ? null : marked.score;
  const none = { score: '', outOf: '', percent: '', isComplete: null };
  if (piece.scoring === 'complete') return { ...none, isComplete: score === null ? null : score > 0 };
  if (piece.scoring !== 'points') return none;
  const total = outOfFor(piece, marked);
  const outOf = pointsText(total);
  return score === null
    ? { ...none, outOf }
    : { ...none, outOf, score: pointsText(score), percent: percentText(pointsPercent(score, total)) };
}

/** Null when it says nothing the report doesn't. */
function pieceCard(given: Given): FeedbackPiece | null {
  const { cell, piece, marked, parts } = given;
  const { classId, assessmentId } = cell;
  const isOff = marked.status === 'missing' || marked.status === 'excused';
  const marking = readMarking(classId, assessmentId);
  const rubric = marking && rubricOn(given, marking);
  const comment = feedbackOf(parts).split('\n').filter(Boolean);
  const isScored = rubric?.rows.some(({ levels }) => levels.some(({ isChosen }) => isChosen)) ?? false;
  const isWritten = comment.length > 0 || (rubric?.rows.some(row => row.comment || row.wentBeyond) ?? false);
  // Only a rubric of the teacher's own prints for its marks alone.
  if (!isWritten && (isOff || !isScored || marking?.kind === 'competencies')) return null;
  const { things, work } = layer();
  const status = statusOf(marked);
  return {
    id: piece.id,
    title: work.read(classId, piece.id)?.title ?? '',
    category: things.list(classId, 'category').find(({ id }) => id === piece.category)?.name ?? '',
    day: piece.date,
    kind: rubric ? 'rubric' : piece.scoring === 'complete' ? 'complete' : 'points',
    grade: isOff ? '' : gradeOf(given),
    status: status === 'Missing' || status === 'Excused' || status === 'Late' ? status : '',
    comment,
    rubric,
    ...scoreOf(given, isOff),
    recording: recordingOf(given, isOff),
  };
}

/** Never one marked Concern or Note, one made from a reflection, or one on a piece of work. */
function observationsOf(classId: ClassId, studentId: StudentId, report: number): ReportFeedback['observations'] {
  const term = termOf(classId, report);
  return readClassObservations(classId)
    .filter(note => note.studentId === studentId && !isPrivate(note) && note.work === null && note.text.trim())
    .filter(({ day }) => !term || (day >= term.starts && day <= term.ends))
    .map(({ id, day, text, written, tags, mapLineId }) => {
      const line = mapLineId && layer().things.read(classId, 'competency', toCompetencyId(mapLineId));
      const names = [line ? line.name || headingOf(line) : '', ...tags.map(({ name }) => name)];
      return { id, day, text: text.trim(), written, tags: [...new Set(names.filter(Boolean))] };
    })
    .sort((one, other) => one.day.localeCompare(other.day) || one.written.localeCompare(other.written))
    .map(({ written: _written, ...observation }) => observation);
}

const readKept = kept((classId: ClassId, studentId: StudentId, report: string): ReportFeedback => {
  const grades = reportGrades(classId, Number(report));
  if (!grades) return { pieces: [], observations: [] };
  const pieces = grades.work
    .filter(({ scoring }) => scoring !== 'reading')
    .flatMap(piece => {
      const cell = { classId, studentId, assessmentId: piece.id };
      return pieceCard({ cell, grades, piece, marked: grades.mark(studentId, piece), parts: handed(cell) }) ?? [];
    })
    .sort((one, other) => one.day.localeCompare(other.day) || one.title.localeCompare(other.title));
  return { pieces, observations: observationsOf(classId, studentId, Number(report)) };
});

/** As of the report's last day, and from returned grades only (reportCard.ts). */
export const readReportFeedback = (classId: ClassId, studentId: StudentId, report: number): ReportFeedback =>
  readKept(classId, studentId, String(report));
