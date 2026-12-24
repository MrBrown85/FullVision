// What an assessment asks students to send, and until when: the Student Work card of the form. What is kept is what
// today's form keeps (teacher/assign-form-rec.ts, teacher/assign-form-work.ts).
import type { Way } from './assessmentFields.ts';
import { storedPiece } from './assessmentFields.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import { hasQuiz } from './grading.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { BuildFlags } from '../shared/build-flags.ts';
import { _assessmentDispatchQueue } from '../shared/data-assessments.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import {
  getAssessmentStudentWork,
  getCourseSendWork,
  getCourseSubmissions,
  saveAssessmentStudentWork,
  saveDemoStudentWork,
  studentWorkLive,
} from '../shared/data-student-work.ts';
import { workKindsKnown } from '../shared/data-work-kinds.ts';
import { termLastDay } from '../shared/data-work-until.ts';

export type WorkKind = 'photos' | 'files' | 'writing' | 'recording' | 'link';

export interface HandInAsked {
  readonly takes: boolean;
  /** Kept while `takes` is false, for a Yes again. */
  readonly kinds: readonly WorkKind[];
  /** The longest recording. Null for no limit. */
  readonly minutes: number | null;
  /** For a pair or group: that long for each student, not in all. */
  readonly isEach: boolean;
  readonly takesLate: boolean;
  /** How long late work is taken: always, to the end of the due date's term, or to `until`. */
  readonly late: 'keep' | 'term' | 'until';
  /** YYYY-MM-DD, or ''. */
  readonly until: string;
  readonly showsFeedback: boolean;
  /** Students make their own pairs or groups: never, freely, or once the teacher says so. */
  readonly ownGroups: 'no' | 'yes' | 'ok';
  /** The most in one. Null for any number. */
  readonly ownMost: number | null;
}

/** What a new assessment starts with. */
export const FIRST_WORK: HandInAsked = {
  takes: false,
  kinds: ['photos', 'files', 'writing'],
  minutes: null,
  isEach: false,
  takesLate: true,
  late: 'keep',
  until: '',
  showsFeedback: true,
  ownGroups: 'no',
  ownMost: null,
};

export interface WorkOffer {
  /** The class has Send Work on. */
  readonly isOffered: boolean;
  /** Recording and Link can be ticked. */
  readonly hasRecording: boolean;
  /** Each kind can be ticked on its own. An older server keeps Photos and Text Editor on, and a link only with a
      recording. */
  readonly hasEachKind: boolean;
  readonly hasOwnGroups: boolean;
}

export const readWorkOffer = kept((classId: ClassId): WorkOffer => ({
  isOffered:
    fieldsOf(getReturnSettings(classId))['student_page'] === true &&
    (inDemoMode() || Boolean(studentWorkLive(classId))) &&
    fieldsOf(getCourseSendWork(classId))['send_work'] === true,
  hasRecording: BuildFlags.on('recordings'),
  hasEachKind: workKindsKnown(classId),
  hasOwnGroups: BuildFlags.on('workTogether'),
}));

/** The last day of the term that holds this day. '' when none does. */
export const termEnd = (classId: ClassId, day: string): string => termLastDay(classId, day);

export const readWorkAsked = kept((classId: ClassId, id: AssessmentId): HandInAsked => {
  const row = fieldsOf(getAssessmentStudentWork(classId, id));
  const sends = textOf(row['students_send']);
  const takes = sends === 'photos' || sends === 'photos_files';
  const has: Readonly<Record<WorkKind, boolean>> = {
    photos: row['takes_photos'] !== false,
    files: sends !== 'photos',
    writing: row['takes_writing'] !== false,
    recording: row['takes_recording'] === true,
    link: row['takes_link'] === true,
  };
  return {
    takes,
    kinds: KINDS.filter(kind => has[kind]),
    minutes: numberOf(row['recording_minutes']),
    isEach: row['recording_minutes_per'] === 'each',
    takesLate: row['after_due'] !== 'stop',
    late: oneOf(row['after_due'], ['term', 'until']) ?? 'keep',
    until: textOf(row['accept_until']).slice(0, 10),
    showsFeedback: row['students_see_markup'] !== false,
    ownGroups: oneOf(row['self_groups'], ['yes', 'ok']) ?? 'no',
    ownMost: numberOf(row['self_group_max']),
  };
});

/** In the order they are offered. */
export const KINDS: readonly WorkKind[] = ['photos', 'files', 'writing', 'recording', 'link'];

/** The keys a recording and students' own groups are kept under, with what each is when nothing was said. */
const RECORDING: Fields = {
  takes_recording: false,
  recording_minutes: null,
  recording_minutes_per: 'all',
  takes_link: false,
  self_groups: 'no',
  self_group_max: null,
};

function rowOf(asked: HandInAsked, way: Way, hasEachKind: boolean): Fields {
  const has = (kind: WorkKind) => asked.kinds.includes(kind);
  const late = asked.late === 'until' && !asked.until ? 'keep' : asked.late;
  return {
    students_send: asked.takes ? (has('files') ? 'photos_files' : 'photos') : 'nothing',
    after_due: asked.takesLate ? late : 'stop',
    accept_until: asked.takesLate && late === 'until' ? asked.until : null,
    students_see_markup: asked.showsFeedback,
    takes_photos: has('photos'),
    takes_writing: has('writing'),
    takes_recording: has('recording'),
    takes_link: has('link') && (hasEachKind || has('recording')),
    recording_minutes: asked.minutes,
    recording_minutes_per: asked.isEach ? 'each' : 'all',
    self_groups: asked.ownGroups,
    self_group_max: way === 'pair' ? null : asked.ownMost,
  };
}

/** What `saveAssessmentStudentWork` leaves for its caller: the recording, and students' own groups. Demo Mode keeps them
    in the piece's own row. Signed in they are another call, with only what changed. */
function saveRecording(classId: ClassId, id: AssessmentId, row: Fields, now: Fields, hasEachKind: boolean): void {
  if (inDemoMode()) {
    const work = fieldsOf(getCourseSubmissions(classId));
    const own = Object.fromEntries(Object.keys(RECORDING).map(key => [key, row[key]]));
    const assessments = listOf(work['assessments'])
      .map(fieldsOf)
      .map(each => (each['id'] === id ? { ...each, ...own } : each));
    saveDemoStudentWork(classId, { ...work, assessments });
    return;
  }
  const isSent = (key: string) => {
    const isKind = key === 'takes_recording' || key === 'takes_link';
    // With the kinds known they went with the row, and on a No they would turn the piece into a Yes.
    if (isKind && (hasEachKind || row['students_send'] === 'nothing')) return false;
    return key in now ? row[key] !== now[key] : row[key] !== RECORDING[key];
  };
  const patch = Object.fromEntries(
    Object.keys(RECORDING)
      .filter(isSent)
      .map(key => [key, row[key]]),
  );
  if (Object.keys(patch).length) RecordingData.saveSettings(classId, id, patch).catch(() => {}); // the sync dot says so
}

/** How the form stood when it opened: `way` is null for a new assessment, and `due` is '' with none. */
export interface WorkWas {
  readonly way: Way | null;
  readonly due: string;
}

/** Keeps the card's answers, and sends what changed. Nothing in a class that doesn't take work. */
export function saveWorkAsked(classId: ClassId, id: AssessmentId, asked: HandInAsked, way: Way, was: WorkWas): void {
  if (!readWorkOffer(classId).isOffered || hasQuiz(classId, id)) return;
  const hasEachKind = workKindsKnown(classId);
  const save = () => {
    const now = fieldsOf(getAssessmentStudentWork(classId, id, true));
    // Group work is shared: one sends for all of them. A piece kept as Each Student stays so.
    const isShared = !was.way || was.way === 'individual' || now['group_work'] === 'group';
    const row = { ...rowOf(asked, way, hasEachKind), group_work: way !== 'individual' && isShared ? 'group' : 'each' };
    if (saveAssessmentStudentWork(classId, id, row).ok) saveRecording(classId, id, row, now, hasEachKind);
    noteChoice(); // nothing else tells of it
  };
  // The server refuses a last day before the due date, so a due date moved earlier goes to it first.
  const due = textOf(fieldsOf(storedPiece(classId, id))['dueDate']).slice(0, 10);
  const queued = _assessmentDispatchQueue[classId];
  if (was.due && (!due || due < was.due) && queued !== undefined) queued.then(save, save);
  else save();
}
