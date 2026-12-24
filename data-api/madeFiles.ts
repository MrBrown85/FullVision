// A teacher's files put in as a student's work by an app, which has made them into pages itself: shared/photo-shrink.ts
// needs a browser. Everything after that, and every word of a refusal, is the web's own (handIn.ts, addFiles).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import type { AddWorkPrepared } from '../shared/add-work-files.ts';
import '../shared/photo-shrink.ts'; // why a file is refused
import { STUDENT_WORK_MAX_PAGES } from '../shared/data-student-work.ts';
import type { Cell } from './marks.ts';

/** A file the app keeps, by the name it keeps it under. */
export interface AppFile {
  readonly name: string;
  readonly bytes: number;
}

/** A page, as a JPEG with nothing of the photo's own in it. */
export interface MadePage {
  readonly photo: AppFile;
  readonly thumb: AppFile;
  /** SHA-256 of the photo, in hexadecimal. */
  readonly hash: string;
  readonly width: number;
  readonly height: number;
}

/** Why the app couldn't use a file: a reason of PhotoShrink's. */
export interface FileRefused {
  readonly kind: string;
  readonly reason: string;
  readonly isLocked: boolean;
}

export interface MadeFiles {
  readonly pages: readonly MadePage[];
  readonly refused: FileRefused | null;
  /** What shared/word-writing.ts answered for the Word file among them, as JSON. '' for none. */
  readonly word: string;
  readonly wordFile: AppFile | null;
  /** How many Word files there were. */
  readonly words: number;
}

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const FAILED = "The photos couldn't be kept. Try again.";

/** The app's file, as the data layer takes one (scripts/teacher-pack/files.mjs). */
function blobOf({ name, bytes }: AppFile, type: string): Blob {
  const make = fieldsOf(Reflect.get(globalThis, 'FullVisionTeacher'))['file'];
  const made: unknown = typeof make === 'function' ? Reflect.apply(make, undefined, [name, bytes, type]) : null;
  if (made instanceof Blob) return made;
  throw new Error('Only an app gives files by name');
}

const pageOf = ({ photo, thumb, hash, width, height }: MadePage): AddWorkPrepared['pages'][number] => ({
  blob: blobOf(photo, 'image/jpeg'),
  thumb: blobOf(thumb, 'image/jpeg'),
  hash,
  width,
  height,
  bytes: photo.bytes,
  quality: 0,
  sharpness: null,
  blurry: false,
});

/** Adds them. '' once they are in, or why none of them went in. */
export async function addMadeFiles(cell: Cell, files: MadeFiles): Promise<string> {
  const { classId, studentId, assessmentId } = cell;
  if (!may(classId, 'edit')) return FAILED;
  try {
    const { AddWorkFiles } = await import('../shared/add-work-files.ts');
    const { refused, wordFile } = files;
    if (files.words > 1) return AddWorkFiles.ONE_WORD;
    const word = files.word ? fieldsOf(JSON.parse(files.word)) : null;
    if (word && word['ok'] !== true) return AddWorkFiles.wordRefusal({ reason: textOf(word['reason']) });
    if (refused) return AddWorkFiles.refusal({ ...refused, locked: refused.isLocked });
    if (files.pages.length > STUDENT_WORK_MAX_PAGES) return AddWorkFiles.answer({ result: 'too_many_pages' });
    if (!files.pages.length && !word) return AddWorkFiles.refusal(null);
    const answer: unknown = await AddWorkFiles.hand(classId, studentId, assessmentId, {
      pages: files.pages.map(pageOf),
      said: '',
      writing: word ? word['doc'] : null,
      original: word && wordFile ? new File([blobOf(wordFile, DOCX)], 'work.docx', { type: DOCX }) : null,
    });
    noteChoice();
    const result = textOf(fieldsOf(answer)['result']);
    return result === 'sent' ? '' : AddWorkFiles.answer({ result });
  } catch {
    return FAILED;
  }
}
