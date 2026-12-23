// Download All My Data: one Excel file of every class. shared/all-my-data.ts makes it, for today's app too. The web only.
// It, the questionnaires and ExcelJS load when the teacher asks for the file, never with the page.
import { readTeacherName } from './account.ts';
import { fieldsOf } from './check.ts';
import { loadAllMyData } from './layer.ts';

const FAILED_SHOWN = 4000;
const LINK_KEPT = 60_000;

/** Makes the file and saves it. `say` is given the words to show meanwhile, and none when it is over. */
export async function downloadAllMyData(say: (words: string) => void): Promise<void> {
  try {
    const { AllMyData } = await loadAllMyData();
    await AllMyData.run({ teacher: async () => readTeacherName() ?? 'Demo Teacher', library, say, save });
  } catch (error) {
    // The code itself didn't come. Anything later, `run` says for itself, in the same words.
    say('The file could not be made. Please try again.');
    setTimeout(() => say(''), FAILED_SHOWN);
    throw error;
  }
}

const excel = (): unknown => fieldsOf(globalThis)['ExcelJS'];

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

function save(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), LINK_KEPT);
}
