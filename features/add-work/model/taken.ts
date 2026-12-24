// Which of the files dropped or chosen are read, and in what order.
import { compareFileNames } from '../../../data-api/addWork.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { matchIn } from './match.ts';

/** A file before it is opened. */
export interface Offered {
  /** Its name, after the folders it is in: "Period 2/Scan 1.pdf". */
  readonly path: string;
  /** "image/jpeg". '' when the system doesn't say. */
  readonly type: string;
}

export interface Taken {
  /** The files to read, by their place in what was offered, in the order to read them. */
  readonly places: readonly number[];
  /** What was left out. '' for nothing. */
  readonly said: string;
  /** One PDF with no student's name: it may be the pile itself, to be split and never given to a student. */
  readonly isScan: boolean;
}

const MOST_FILES = 300;
/** The Office files are read only to say "Save it as a PDF first." */
const READS = /\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?|pdf|docx?|docm|dotx?|pptx?|pptm|ppsx?|potx?)$/i;

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** The system's own, such as .DS_Store: left out without a word. */
export const isHidden = (path: string): boolean =>
  path.split('/').some(part => part.startsWith('.') || part === '__MACOSX');

/** Whether it may be a photo or a PDF, or is one to refuse by name. */
export const isRead = ({ path, type }: Offered): boolean =>
  type.startsWith('image/') || type === 'application/pdf' || READS.test(path);

const isPdf = ({ path, type }: Offered): boolean => type === 'application/pdf' || /\.pdf$/i.test(path);

function leftOutWords(passed: number, isOver: boolean): string {
  const words = isOver ? [`Only the first ${MOST_FILES} files were read. Add the rest after these.`] : [];
  if (passed === 1) words.push('1 file that isn’t a photo or PDF was passed over.');
  else if (passed) words.push(`${passed} files that aren’t photos or PDFs were passed over.`);
  return words.join(' ');
}

/** Files dropped off a student, or chosen for the class. The first 300 are taken as they came, then put in order. */
export function takeFiles(
  classId: ClassId,
  assessmentId: AssessmentId,
  offered: readonly Offered[],
  isBusy: boolean,
): Taken {
  const seen = offered.map((file, place) => ({ ...file, place })).filter(({ path }) => !isHidden(path));
  const read = seen.filter(isRead);
  const said = leftOutWords(seen.length - read.length, read.length > MOST_FILES);
  const [only] = read;
  if (only && read.length === 1 && !isBusy && isPdf(only)) {
    const { doubt } = matchIn(classId, assessmentId, nameOf(only.path));
    if (doubt === 'no_name' || doubt === 'unknown') return { places: [], said, isScan: true };
  }
  const inOrder = read.slice(0, MOST_FILES).sort((a, b) => compareFileNames(nameOf(a.path), nameOf(b.path)));
  return { places: inOrder.map(({ place }) => place), said, isScan: false };
}
