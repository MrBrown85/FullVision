// The new data layer under the same screens, for a build made with FV_LAYER=new. A file in door/ takes the place of the one
// with its name in data-api/, whoever asks for it. One not written yet keeps today's, and so does all it asks for: today's
// layer has nothing loaded, so its page is blank and saves nothing. When FullVision moves to the new database, door/
// becomes data-api/ and this file goes.
import { existsSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const TODAYS = resolve(ROOT, 'data-api') + sep;
const NEW = resolve(ROOT, 'door') + sep;
/** Today's files that serve either layer as they are, so what they ask for is the new one's. */
const SERVE_BOTH = [
  'account',
  'allMyData',
  'commentShown',
  'curriculum',
  'deleteWords',
  'devicePrefs',
  'gradeMoves',
  'gradePresses',
  'heldDraft',
  'layer',
  'linkedCopies',
  'linkedRubrics',
  'news',
  'phoneApp',
  'quizConfirm',
  'quizGrading',
  'quizMadeSave',
  'quizMarks',
  'quizQuestions',
  'quizResults',
  'quizRows',
  'quizTries',
  'quizzes',
  'returnSoon',
  'rubricLevels',
  'signIn',
  'undo',
  'useDoor',
  'useUncovered',
].map(name => `${TODAYS}${name}.ts`);

/** The new file for one of today's, or null. `asker`: who imports it. */
export function twinOf(file, asker) {
  if (!file.startsWith(TODAYS) || (asker.startsWith(TODAYS) && !SERVE_BOTH.includes(asker))) return null;
  const twin = NEW + file.slice(TODAYS.length);
  // A new file may build on the one it replaces.
  return twin !== asker && existsSync(twin) ? twin : null;
}

export const newDoor = {
  name: 'fv-new-door',
  enforce: /** @type {const} */ ('pre'),
  /** @param {string} source @param {string | undefined} importer */
  resolveId(source, importer) {
    if (process.env.FV_LAYER !== 'new' || !importer || !source.startsWith('.')) return null;
    const asker = importer.split('?')[0];
    return twinOf(resolve(dirname(asker), source), asker);
  },
};

const LAYER = resolve(ROOT, 'layer') + sep;
const IN_APP = resolve(LAYER, 'app') + sep;

/** In the iPhone app's pack, a file in layer/app/ takes the place of the one with its name in layer/: what a browser would
 * keep, the app does. */
export const layerInApp = {
  name: 'fv-layer-in-app',
  enforce: /** @type {const} */ ('pre'),
  /** @param {string} source @param {string | undefined} importer */
  resolveId(source, importer) {
    if (!importer || !source.startsWith('.')) return null;
    const file = resolve(dirname(importer.split('?')[0]), source);
    if (!file.startsWith(LAYER) || file.startsWith(IN_APP)) return null;
    const own = IN_APP + file.slice(LAYER.length);
    return existsSync(own) ? own : null;
  },
};
