// Files the Mac app has picked. It keeps their bytes itself, and hands over a name: here each is a file as a browser would
// give it (scripts/teacher-pack/files.mjs).
import { fieldsOf } from './check.ts';

interface PickedPage {
  /** What the app calls it. */
  readonly file: string;
  readonly bytes: number;
}

export interface PickedFile {
  readonly file: string;
  readonly bytes: number;
  /** "Lab 1.pdf" */
  readonly name: string;
  readonly type: string;
  /** A PDF's pages, as pictures the app has made. None for any other file. */
  readonly pages: readonly PickedPage[];
  /** Why the app couldn't make a PDF into pages. '' when it could. */
  readonly problem: string;
}

function given(name: string, bytes: number, type: string): Blob {
  const { file } = fieldsOf(Reflect.get(globalThis, 'FullVisionTeacher'));
  const blob: unknown = typeof file === 'function' ? Reflect.apply(file, null, [name, bytes, type]) : null;
  if (blob instanceof Blob) return blob;
  throw new Error('Only the app can hand over a file.');
}

/** A browser's File is a Blob with a name, and nothing here asks for more. */
export function fileFrom({ file, bytes, name, type }: PickedFile): File {
  return Object.assign(given(file, bytes, type), { name, lastModified: 0, webkitRelativePath: '' });
}

export const pagesFrom = ({ pages }: PickedFile): readonly Blob[] =>
  pages.map(page => given(page.file, page.bytes, 'image/jpeg'));
