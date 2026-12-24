// Class Settings' Student Page switches: the page itself, when a grade shows on it, and what students can do there.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf } from './check.ts';
import type { GradingStyle } from './classes.ts';
import { readClass } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { draftsWaitingToReturn, getReturnSettings, saveReturnSettings } from '../shared/data-draft-returned.ts';
import { getCourseFeedbackOptions, setCourseFeedbackOptions } from '../shared/data-reflect.ts';
import {
  getCourseSendWork,
  getCourseSubmissions,
  setCourseSendWork,
  studentWorkLive,
} from '../shared/data-student-work.ts';

/** When a grade shows on a student's page: when the teacher returns it, or as soon as it is saved. */
export type ReturnWay = 'on_return' | 'on_save';

/** What a student may do or see on their page. */
export interface Extras {
  readonly sendWork: boolean;
  /** Reflect on Feedback. */
  readonly reflect: boolean;
  /** Show Overall Grade, for the class. */
  readonly overall: boolean;
}

/** One of them. */
export type Extra = 'sendWork' | 'reflect' | 'overall';

export interface PageSwitches {
  readonly isOn: boolean;
  /** Null when the teacher has never chosen: a grade then shows as soon as it is saved. */
  readonly returns: ReturnWay | null;
  /** Null until the server keeps these for the class. */
  readonly extras: Extras | null;
  /** Photos of student work are kept, whatever Send Work is now. */
  readonly hasPhotos: boolean;
  readonly style: GradingStyle;
}

export const readPageSwitches = kept((classId: ClassId): PageSwitches => {
  const { student_page: page, return_grades: returns } = fieldsOf(getReturnSettings(classId));
  const isOn = page === true;
  const feedback = getCourseFeedbackOptions(classId);
  const isKept = isOn && (inDemoMode() || Boolean(studentWorkLive(classId)));
  return {
    isOn,
    returns: oneOf(returns, ['on_return', 'on_save']),
    extras: isKept
      ? {
          sendWork: getCourseSendWork(classId).send_work,
          reflect: feedback.reflect_on_feedback === true,
          overall: feedback.show_my_learning === true,
        }
      : null,
    hasPhotos:
      isKept &&
      listOf(fieldsOf(getCourseSubmissions(classId))['submissions']).some(
        sent => listOf(fieldsOf(sent)['files']).length > 0,
      ),
    style: readClass(classId)?.gradingStyle ?? 'proficiency',
  };
});

export type PageChange = { readonly isOn: boolean } | { readonly returns: ReturnWay };

/** Whether the change stops the class holding grades back, which returns every draft waiting. */
export const releasesDrafts = (change: PageChange): boolean =>
  'isOn' in change ? !change.isOn : change.returns === 'on_save';

/** How many grades wait as drafts, by the server's own count. Null when it can't be known. */
export async function countDrafts(classId: ClassId): Promise<number | null> {
  return numberOf(fieldsOf(await draftsWaitingToReturn(classId))['count']);
}

/** False when it couldn't be changed: then nothing has. Holding grades back waits for the server to say yes. */
export async function changePage(classId: ClassId, change: PageChange): Promise<boolean> {
  if (!may(classId, 'manage')) return false;
  const patch = 'isOn' in change ? { student_page_enabled: change.isOn } : { return_grades: change.returns };
  return fieldsOf(await saveReturnSettings(classId, patch))['ok'] === true;
}

/** Shows at once. One the server refuses goes back, and only the sync dot says so. */
export function setExtra(classId: ClassId, extra: Extra, isOn: boolean): void {
  if (!may(classId, 'manage')) return;
  if (extra === 'sendWork') setCourseSendWork(classId, { send_work: isOn });
  else {
    const patch = extra === 'reflect' ? { reflect_on_feedback: isOn } : { show_my_learning: isOn };
    setCourseFeedbackOptions(classId, patch, crypto.randomUUID()).then(noteChoice, noteChoice);
  }
  noteChoice();
}

/** Preview as Student on My Learning, as it would be with Show Overall Grade on. It saves nothing. */
export async function previewLearning(classId: ClassId, studentId: StudentId, opener: HTMLElement): Promise<void> {
  const { PreviewStudent } = await import('../shared/preview-page.ts');
  PreviewStudent.open(classId, studentId, opener, undefined, { tab: 'learning', learning: true });
}
