// Why a file can't go on a bulletin, in a sentence.
import type { FileRefusal } from '../../../data-api/bulletinFiles.ts';

export const TOO_MANY_IN_ALL = 'A bulletin can hold up to 20 pages in all.';

const WORDS: Readonly<Record<FileRefusal, string>> = {
  tooManyPages: 'That PDF has more than 20 pages.',
  tooLarge: 'That PDF is too large. Save a smaller copy, then add it.',
  locked: 'That PDF has a password. Save a copy without one, then add it.',
  heic: 'Save that photo as a JPEG first, then add it.',
  noPdfReader: 'The PDF reader couldn’t load. Check the connection and try again.',
  noReader: 'The file reader couldn’t load. Check the connection and try again.',
  office: 'Save it as a PDF first.',
  unsupported: 'Choose a photo or a PDF.',
  unreadable: 'That file couldn’t be read. Try another copy of it.',
};

export const refusedFile = (refused: FileRefusal): string => WORDS[refused];
