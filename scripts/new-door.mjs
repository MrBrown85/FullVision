// The new data layer under the same screens, for a build made with FV_LAYER=new. A file in door/ takes the place of the one
// with its name in data-api/, whoever asks for it. One not written yet keeps today's, which has nothing loaded, so its page
// is blank. When FullVision moves to the new database, door/ becomes data-api/ and this file goes.
import { existsSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const TODAYS = resolve(ROOT, 'data-api') + sep;
const NEW = resolve(ROOT, 'door') + sep;

/** The new file for one of today's, or null. `asker`: who imports it. */
export function twinOf(file, asker) {
  if (!file.startsWith(TODAYS)) return null;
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
