// Download All My Data: one Excel file of every class. shared/all-my-data.ts makes it, for today's app too. It, the
// questionnaires' templates and ExcelJS load when the teacher asks for the file, never with the page.
import { readTeacherName } from './account.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf } from './check.ts';
import './layer.ts';

const FAILED_SHOWN = 4000;
const LINK_KEPT = 60_000;

type Say = (words: string) => void;

/** In the browser: makes the file and saves it. `say` is given the words to show meanwhile, and none when it is over. */
export const downloadAllMyData = (say: Say): Promise<void> => make(say, saveInBrowser);

/** A file kept by the app, which reads its bytes at `address`. */
interface MadeFile {
  readonly name: string;
  readonly address: string;
}

let making = '';

/** On the Mac: what to show while the file is made. '' when there is nothing to say. */
export const readMaking = (): string => making;

/** On the Mac: makes the file, for the app to save. Null when it could not be made, which `readMaking` says. */
export async function makeAllMyData(): Promise<MadeFile | null> {
  let made: MadeFile | null = null;
  const say = (words: string) => {
    making = words;
    noteChoice();
  };
  await make(say, (file, name) => {
    made = { name, address: URL.createObjectURL(file) };
  });
  return made;
}

async function make(say: Say, save: (file: Blob, name: string) => void): Promise<void> {
  try {
    const { AllMyData } = await import('../shared/all-my-data.ts');
    await AllMyData.run({ teacher: async () => readTeacherName() ?? 'Demo Teacher', library, say, save });
  } catch (error) {
    // The code itself didn't come. Anything later, `run` says for itself, in the same words.
    say('The file could not be made. Please try again.');
    setTimeout(() => say(''), FAILED_SHOWN);
    throw error;
  }
}

const excel = (): unknown => fieldsOf(globalThis)['ExcelJS'];

/** The Mac has ExcelJS packed with the rest (scripts/teacher-pack/mac.mjs), and is never without it. */
function library(): Promise<unknown> {
  if (excel()) return Promise.resolve(excel());
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/exceljs.min.js';
    script.addEventListener('load', () => resolve(excel()));
    script.addEventListener('error', () => reject(new Error('The spreadsheet library did not load.')));
    document.head.append(script);
  });
}

function saveInBrowser(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), LINK_KEPT);
}
