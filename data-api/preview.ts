// Preview as Student: a student's own page, drawn by the code their phone runs, over the page the teacher is on, from this
// data layer (previewReplies.ts). It shows returned grades only, saves nothing and sends nothing. Escape, ×, a click
// outside and Back all close it, and it closes itself when the class's Student Page goes off or another class is opened.
import { onChange } from './changes.ts';
import { loadCommentEngine } from './commentEngine.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { openClassId } from './open.ts';
import { layer } from './parts.ts';

const hasPage = (classId: ClassId): boolean => layer().things.read(classId, 'class', classId)?.studentPage === true;

/** Its code, drawing from this data layer. */
async function preview() {
  // A student's Next Step is in the comment bank's words. It is large, so the page is drawn again when it comes.
  loadCommentEngine().catch(reportError);
  const [{ PreviewStudent, openPreviewAt }, { previewFrom }, { replies }] = await Promise.all([
    import('../shared/preview-page.ts'),
    import('../shared/preview-replies.ts'),
    import('./previewReplies.ts'),
  ]);
  previewFrom(replies);
  return { PreviewStudent, openPreviewAt };
}

/** On My Learning, as it would be with Show Overall Grade on. */
export const previewLearning = async (classId: ClassId, studentId: StudentId, opener: HTMLElement): Promise<void> => {
  const { PreviewStudent } = await preview();
  PreviewStudent.open(classId, studentId, opener, undefined, { tab: 'learning', learning: true });
};

/** False when it can't be opened: the class's Student Page is off, the student has gone, or, without the internet, its files
    can't be fetched. `opener` gets the keyboard back. */
export const openPreview = async (
  classId: ClassId,
  studentId: StudentId,
  opener: HTMLElement,
  at: 'bulletins' | { readonly work: AssessmentId } | null = null,
): Promise<boolean> => {
  if (!hasPage(classId)) return false;
  const { PreviewStudent, openPreviewAt } = await preview();
  const isOpen = at
    ? openPreviewAt(classId, studentId, opener, at === 'bulletins' ? null : at.work)
    : PreviewStudent.open(classId, studentId, opener, undefined);
  if (!isOpen) return false;
  const open = openClassId();
  const stop = onChange(({ data }) => {
    if (!PreviewStudent.isOpen()) stop();
    else if (!data) return;
    else if (hasPage(classId) && openClassId() === open) PreviewStudent.refresh(classId);
    else PreviewStudent.close();
  });
  return true;
};
