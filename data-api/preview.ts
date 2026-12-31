// Preview as Student: a student's own page, drawn by the code their phone runs, over the page the teacher is on. It shows
// returned grades only, saves nothing and sends nothing. Escape, ×, a click outside and Back all close it, and it
// closes itself when the class's Student Page goes off or another class is opened.
import { onChange } from './changes.ts';
import { listOf } from './check.ts';
import { loadCommentEngine } from './commentEngine.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toClassId, toStudentId } from './ids.ts';
import './layer.ts';
import { isLeftOut, loadLeftOut } from './leftOut.ts';
import { openClassId } from './open.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';

/** On My Learning, as it would be with Show Overall Grade on. It saves nothing. */
export async function previewLearning(classId: ClassId, studentId: StudentId, opener: HTMLElement): Promise<void> {
  const [{ PreviewStudent }] = await Promise.all([
    import('../shared/preview-page.ts'),
    import('../shared/student-view-today.ts'),
  ]);
  PreviewStudent.open(classId, studentId, opener, undefined, { tab: 'learning', learning: true });
}

/** Opens it, at its Bulletins or at a piece of work when `at` says so. `opener` gets the keyboard back. False when it can't be: the class's Student Page is off, the student has
 * gone, or, without the internet, its files can't be fetched. */
export async function openPreview(
  classId: ClassId,
  studentId: StudentId,
  opener: HTMLElement,
  at: 'bulletins' | { readonly work: AssessmentId } | null = null,
): Promise<boolean> {
  if (!getReturnSettings(classId).student_page) return false;
  // A student's Next Step is in the comment bank's words. It is large, so the page is drawn again when it comes.
  loadCommentEngine().catch(reportError);
  const [{ PreviewStudent, openPreviewAt }, { StudentViewToday }] = await Promise.all([
    import('../shared/preview-page.ts'),
    import('../shared/student-view-today.ts'),
    loadLeftOut(classId, studentId, listOf(getAssessments(classId))),
  ]);
  StudentViewToday.leaveOut((cid, sid, piece) => isLeftOut(toClassId(cid), toStudentId(sid), piece));
  const isOpen = at
    ? openPreviewAt(classId, studentId, opener, at === 'bulletins' ? null : at.work)
    : PreviewStudent.open(classId, studentId, opener, undefined);
  if (!isOpen) return false;
  const open = openClassId();
  // It is drawn again when more of the class comes, as its returned grades do.
  const stop = onChange(({ data }) => {
    if (!PreviewStudent.isOpen()) stop();
    else if (!data) return;
    else if (getReturnSettings(classId).student_page && openClassId() === open) PreviewStudent.refresh(classId);
    else PreviewStudent.close();
  });
  return true;
}
