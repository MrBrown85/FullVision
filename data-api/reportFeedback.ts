// The cards that print after a report: each piece's rubric and written feedback as they were returned, and the term's
// observations. A family reads all of it, so a draft, a private observation and a transcript the teacher made are left out.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassState } from './classes.ts';
import { readClassState, readTerms } from './classes.ts';
import type { AssessmentId, ClassId, ObservationId, StudentId } from './ids.ts';
import { studentIdNow, toAssessmentId, toObservationId } from './ids.ts';
import './layer.ts';
import type { Marking, MarkingRow } from './marking.ts';
import { readMarking } from './marking.ts';
import { pieceOf } from './piece.ts';
import { draftsAmong } from './waiting.ts';
import {
  _assessmentDate,
  assessmentCellValue,
  assessmentGroupGrade,
  assessmentInYearToDate,
  courseGradeMode,
  levelWord,
  readAsOfTerm,
  studentPointsReading,
} from '../shared/calc.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { isDibelsScored, isPrivateObservation, normalizeScoreMod, scoreLevelText } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getCategories } from '../shared/data-categories.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import { getStudentQuickObs, resolveTag } from '../shared/data-observations.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { getAssessmentStudentWork } from '../shared/data-student-work.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import { ReportScores } from '../shared/report-scores.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { rubricOf } from './marking.ts';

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

const STATUS = { NS: 'Missing', EXC: 'Excused', LATE: 'Late' } as const;
const statusOf = (code: unknown): FeedbackPiece['status'] =>
  code === 'NS' || code === 'EXC' || code === 'LATE' ? STATUS[code] : '';

function gradeOf(classId: ClassId, studentId: StudentId, piece: Fields): string {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, piece));
  if (cell['kind'] === 'complete') return cell['mark'] === 'complete' ? 'Complete' : 'Incomplete';
  if (cell['kind'] !== 'points' && cell['kind'] !== 'level') return '';
  const style = courseGradeMode(classId);
  const word = style === 'letter' ? '' : textOf(levelWord(classId, numberOf(cell['level']) ?? 0));
  const group = style === 'proficiency' ? null : assessmentGroupGrade(classId, studentId, [piece]);
  return [word, textOf(fieldsOf(group)['letter'])].filter(Boolean).join(' · ');
}

const PROFICIENT = 3;

/** The level a row was given, by the returned score. */
function levelOn(entries: readonly Fields[], rowId: string) {
  const entry = entries.find(({ tagId }) => tagId === rowId);
  return { level: numberOf(entry?.['score']) ?? 0, mod: numberOf(entry?.['mod']) ?? 0 };
}

interface Asked {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  readonly id: AssessmentId;
  readonly entries: readonly Fields[];
}

function rowOf({ classId, studentId, id, entries }: Asked, marking: Marking, row: MarkingRow): FeedbackRow {
  const { level, mod } = levelOn(entries, row.id);
  const key = level > 0 ? RubricScale.fromStored(rubricOf(classId, id), level, mod) : 0;
  const ticked = listOf(ReportScores.getRubricCheckIds(classId, studentId, id));
  const isOwn = marking.kind !== 'competencies';
  const own = { id: row.id };
  const tag = fieldsOf(getTagById(classId, row.id));
  const comment = isOwn
    ? [
        ReportScores.getRubricCriterionComment(classId, studentId, id, own),
        ReportScores.getRubricCriterionOwn(classId, studentId, id, own),
      ]
    : [ReportScores.getTagComment(classId, studentId, id, row.id)];
  return {
    name: row.name,
    levels: row.levels.map(({ key: at, words, checks }) => ({
      words: isOwn ? words : textOf(CompetencyWording.levelWording(tag, at).text),
      checks: marking.kind === 'advanced' ? checks.map(c => ({ words: c.words, isTicked: ticked.includes(c.id) })) : [],
      isChosen: key === at,
    })),
    plusMinus: marking.hasOwnLevels || !normalizeScoreMod(level, mod) ? '' : mod > 0 ? '+' : '−',
    levelName: level > 0 ? textOf(scoreLevelText(level, mod)) : '',
    standard: row.levels.find(({ key: at }) => at === PROFICIENT)?.words ?? '',
    comment: comment.map(textOf).filter(Boolean).join(' ').trim(),
    wentBeyond:
      marking.kind === 'singlePoint'
        ? textOf(ReportScores.getRubricCriterionBeyond(classId, studentId, id, own)).trim()
        : '',
  };
}

function rubricOn(asked: Asked): FeedbackRubric | null {
  const marking = readMarking(asked.classId, asked.id);
  if (!marking) return null;
  const rubric = rubricOf(asked.classId, asked.id);
  const isOverall = marking.kind === 'competencies' && !marking.takesComments;
  return {
    name: marking.name || (isOverall ? 'General Rubric' : 'Competency Rubric'),
    isSinglePoint: marking.kind === 'singlePoint',
    levels: marking.levels.map(({ key, name }) => (marking.hasOwnLevels ? RubricScale.label(rubric, key) : name)),
    rows: marking.rows.map(row => rowOf(asked, marking, row)),
  };
}

/** How long the parts are, without what was cut from them. */
function totalOf(parts: readonly unknown[]): number {
  const total: unknown = RecordingModel.total(
    parts.map(fieldsOf).map(({ ms, keep }) => ({
      id: '',
      name: '',
      by: '',
      speakers: [],
      peaks: [],
      mime: '',
      at: '',
      state: 'ready' as const,
      ms: numberOf(ms) ?? 0,
      keep: listOf(keep).map(range => listOf(range).map(end => numberOf(end) ?? 0)),
    })),
  );
  return numberOf(total) ?? 0;
}

/** What the student page would show of it: no comment at its time while Students See Your Mark Up is off, the piece is
 * Missing, or a newer mark still waits. */
function recordingOf({ classId, studentId, id }: Asked, isOff: boolean): FeedbackRecording | null {
  const recording = fieldsOf(RecordingData.of(classId, id, studentId));
  const parts = listOf(recording['parts']);
  if (!parts.length) return null;
  const names = new Map(rubricOf(classId, id).criteria.map(({ id: row, name }) => [textOf(row), name]));
  const said = (rows: unknown): readonly Said[] =>
    listOf(rows)
      .map(fieldsOf)
      .filter(({ text }) => textOf(text).trim())
      .sort((a, b) => (numberOf(a['at']) ?? 0) - (numberOf(b['at']) ?? 0))
      .map(({ at, text, crit }) => ({
        at: RecordingModel.fmt(numberOf(at) ?? 0),
        words: textOf(text).trim(),
        about: names.get(textOf(crit)) ?? '',
      }));
  const sees = fieldsOf(getAssessmentStudentWork(classId, id))['students_see_markup'] !== false;
  const isShown = sees && !isOff && !draftsAmong(classId, id, [studentId]).length;
  const { by, lines } = fieldsOf(recording['transcript']);
  const count = `${parts.length} ${parts.length === 1 ? 'Part' : 'Parts'}`;
  return {
    line: `Recording · ${RecordingModel.fmt(totalOf(parts))} · ${count}`,
    comments: isShown ? said(RecordingData.comments(classId, id, studentId)) : [],
    transcript: by === 'students' ? said(lines) : [],
  };
}

function pieceCard(classId: ClassId, studentId: StudentId, piece: Fields): FeedbackPiece | null {
  const id = toAssessmentId(piece['id']);
  const entries = listOf(ReportScores.entries(classId, studentId))
    .map(fieldsOf)
    .filter(({ assessmentId }) => assessmentId === id);
  const asked = { classId, studentId, id, entries };
  const status = statusOf(ReportScores.getAssignmentStatus(classId, studentId, id));
  const isOff = status === 'Missing' || status === 'Excused';
  const note = textOf(entries.find(entry => entry['note'])?.['note']);
  const comment = note
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean);
  const cell = fieldsOf(assessmentCellValue(classId, studentId, piece));
  const isPoints = !readMarking(classId, id);
  const isComplete = piece['scoreMode'] === 'completion' || cell['kind'] === 'complete';
  const rubric = isPoints ? null : rubricOn(asked);
  const isScored = rubric?.rows.some(({ levels }) => levels.some(({ isChosen }) => isChosen)) ?? false;
  const isWritten = comment.length > 0 || (rubric?.rows.some(row => row.comment || row.wentBeyond) ?? false);
  // A competency's own levels say nothing the report doesn't: only a rubric of the teacher's prints for its marks alone.
  const isOwnRubric = readMarking(classId, id)?.kind !== 'competencies';
  if (!isWritten && (isPoints || isOff || !isScored || !isOwnRubric)) return null;
  const score = isPoints && !isOff ? numberOf(ReportScores.getPointsScore(classId, studentId, id)) : null;
  const points = isPoints && !isComplete ? fieldsOf(studentPointsReading(classId, studentId, piece, score ?? 0)) : {};
  const mark: unknown = isComplete && !isOff ? ReportScores.getCompletionMark(classId, studentId, id) : null;
  return {
    id,
    title: textOf(piece['title']),
    category: textOf(
      listOf(getCategories(classId))
        .map(fieldsOf)
        .find(each => each['id'] === (piece['categoryId'] || piece['category_id']))?.['name'],
    ),
    day: textOf(_assessmentDate(piece)),
    kind: !isPoints ? 'rubric' : isComplete ? 'complete' : 'points',
    grade: isOff ? '' : gradeOf(classId, studentId, piece),
    status,
    comment,
    rubric,
    score: score === null ? '' : textOf(points['score']),
    outOf: textOf(points['outOf']),
    percent: score === null ? '' : textOf(points['percent']),
    isComplete: mark === null ? null : mark === 'complete',
    recording: recordingOf(asked, isOff),
  };
}

/** Never one marked Concern or Note, one made from a reflection, or one on a piece of work. */
function observationsOf(classId: ClassId, studentId: StudentId, report: number): readonly FeedbackObservation[] {
  const term = readTerms(classId).find(({ number }) => number === report);
  return listOf(getStudentQuickObs(classId, studentId))
    .flatMap(row => {
      const note = fieldsOf(row);
      const day = (textOf(note['date']) || textOf(note['created'])).slice(0, 10);
      const text = textOf(note['text']).trim();
      const isPrivate = isPrivateObservation({
        context: textOf(note['context']),
        sentiment: textOf(note['sentiment']),
      });
      if (isPrivate || note['assignmentContext'] || !text) return [];
      if (term && (!day || day < term.starts || day > term.ends)) return [];
      const competency = fieldsOf(getTagById(classId, textOf(note['competencyId'])));
      const tags = [
        textOf(competency['label']) || textOf(competency['name']),
        ...listOf(note['dims']).map(dim => textOf(resolveTag(textOf(dim)).label)),
      ];
      const written = textOf(note['created']);
      return [{ id: toObservationId(note['id']), day, text, written, tags: [...new Set(tags.filter(Boolean))] }];
    })
    .sort((a, b) => a.day.localeCompare(b.day) || a.written.localeCompare(b.written))
    .map(({ written: _written, ...observation }) => observation);
}

function feedbackOf(classId: ClassId, studentId: StudentId, report: number): ReportFeedback {
  const pieces = listOf(getAssignedAssessments(classId))
    .map(row => pieceOf(classId, toAssessmentId(fieldsOf(row)['id'])) ?? {})
    .filter(piece => piece['id'] && !isDibelsScored(piece) && assessmentInYearToDate(classId, piece))
    .flatMap(piece => pieceCard(classId, studentId, piece) ?? [])
    .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title));
  return { pieces, observations: observationsOf(classId, studentId, report) };
}

const NONE: ReportFeedback = { pieces: [], observations: [] };

const readKept = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    report: string,
    state: ClassState,
    isReady: 'ready' | '',
  ): ReportFeedback => {
    if (state === 'coming' || !isReady) return NONE;
    let feedback = NONE;
    ReportScores.withReportScores('progress', () => {
      readAsOfTerm(classId, Number(report), () => {
        feedback = feedbackOf(classId, studentId, Number(report));
      });
    });
    return feedback;
  },
);

/** As of the report's last day, and from returned grades only (reportCard.ts). */
export const readReportFeedback = (classId: ClassId, studentId: StudentId, report: number): ReportFeedback =>
  readKept(
    classId,
    studentIdNow(studentId),
    String(report),
    readClassState(classId),
    ReportScores.ready(classId) ? 'ready' : '',
  );
