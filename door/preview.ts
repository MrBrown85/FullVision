// Preview as a Student, over the new data layer (previewReplies.ts). It is the preview data-api/preview.ts opens: it shows
// returned grades only, saves nothing and sends nothing.
import type { openPreview as openToday, previewLearning as learningToday } from '../data-api/preview.ts';
import { onChange } from './changes.ts';
import { loadCommentEngine } from './commentEngine.ts';
import type { ClassId } from './ids.ts';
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
export const previewLearning: typeof learningToday = async (classId, studentId, opener) => {
  const { PreviewStudent } = await preview();
  PreviewStudent.open(classId, studentId, opener, undefined, { tab: 'learning', learning: true });
};

/** False when it can't be opened: the class's Student Page is off, the student has gone, or, without the internet, its files
    can't be fetched. `opener` gets the keyboard back. */
export const openPreview: typeof openToday = async (classId, studentId, opener, at = null) => {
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
