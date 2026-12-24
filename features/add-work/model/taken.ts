// Which of the files dropped or chosen are read, and in what order.
import { compareFileNames } from '../../../data-api/addWork.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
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
  /** One PDF that names no student for certain: it is taken for the pile itself, to be split. */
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
export function takeFiles(places: readonly WorkPlace[], offered: readonly Offered[], isBusy: boolean): Taken {
  const seen = offered.map((file, place) => ({ ...file, place })).filter(({ path }) => !isHidden(path));
  const read = seen.filter(isRead);
  const said = leftOutWords(seen.length - read.length, read.length > MOST_FILES);
  const [only] = read;
  // Its name has to be certain, or it is the pile.
  if (only && read.length === 1 && !isBusy && isPdf(only) && matchIn(places, nameOf(only.path)).kind !== 'one')
    return { places: [only.place], said, isScan: true };
  const inOrder = read.slice(0, MOST_FILES).sort((a, b) => compareFileNames(nameOf(a.path), nameOf(b.path)));
  return { places: inOrder.map(({ place }) => place), said, isScan: false };
}
