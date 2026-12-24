// Preview as Student: a student's own page, drawn by the code their phone runs, over the page the teacher is on. It shows
// returned grades only, saves nothing and sends nothing. Escape, ×, a click outside and Back all close it.
import { onChange } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';

/** Opens it. `opener` gets the keyboard back. False when it can't be: the class's Student Page is off, the student has
 * gone, or, without the internet, its files can't be fetched. */
export async function openPreview(classId: ClassId, studentId: StudentId, opener: HTMLElement): Promise<boolean> {
  if (!getReturnSettings(classId).student_page) return false;
  const { PreviewStudent } = await import('../shared/preview-page.ts');
  if (!PreviewStudent.open(classId, studentId, opener, undefined)) return false;
  // It is drawn again when more of the class comes, as its returned grades do.
  const stop = onChange(({ data }) => {
    if (!PreviewStudent.isOpen()) stop();
    else if (data) PreviewStudent.refresh(classId);
  });
  return true;
}
