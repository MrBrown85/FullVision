// What a student handed in besides pages and writing: a file read in its own app, the Word file a writing came from, and
// a link. A file is only ever saved to the device, never shown.
import type { Cell } from '../data-api/marks.ts';
import type { FileToSave } from '../data-api/workFiles.ts';
import { readAssessment } from './assessments.ts';
import type { ClassId, HandInId } from './ids.ts';
import { layer } from './parts.ts';
import { kindOf, originalIn } from './whatCame.ts';

export type { FileToSave, KeptWorkFile, WorkLink } from '../data-api/workFiles.ts';

const sentIn = (classId: ClassId, id: HandInId) => {
  const { things } = layer();
  const handin = things.read(classId, 'handin', id);
  const files = handin ? things.list(classId, 'file').filter(each => each.handin === id) : [];
  return handin && { ...handin, files };
};

/** Whether the Word file a writing came from is kept. */
export const hasWordFile = ({ classId }: Cell, id: HandInId): Promise<boolean> => {
  const sent = sentIn(classId, id);
  return Promise.resolve(Boolean(sent?.writing && originalIn(sent)));
};

/** With nothing a file's name can't hold. */
const clean = (words: string): string =>
  words
    // oxlint-disable-next-line no-control-regex -- those are what it takes out
    .replace(/[\u0000-\u001f\u007f"\\/:*?<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** "Lab 3 - Dee Moss.docx". */
function nameOf(classId: ClassId, sent: NonNullable<ReturnType<typeof sentIn>>, type: string): string {
  const student =
    sent.student &&
    layer()
      .students.list(classId)
      .find(({ id }) => id === sent.student);
  const title = sent.work && readAssessment(classId, sent.work)?.title;
  const who = student ? clean(`${student.firstName} ${student.lastName}`) : '';
  const base = [clean(title || '') || 'Writing', who].filter(Boolean).join(' - ').slice(0, 120);
  return `${base}.${kindOf(type) ?? 'docx'}`;
}

/** The file as it was handed in. Null when it can't be had. */
export async function openFile(classId: ClassId, id: HandInId): Promise<FileToSave | null> {
  const sent = sentIn(classId, id);
  const file = sent && originalIn(sent);
  if (!file) return null;
  const data = await layer()
    .files.open(classId, file, 'whole')
    .catch(() => null);
  return data && { address: URL.createObjectURL(data), name: nameOf(classId, sent, file.type), isHere: true };
}
