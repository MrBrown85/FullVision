// The iPhone app has no browser: in its pack a file in layer/app/ takes the place of the one with its name in layer/.
import { existsSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

const LAYER = resolve(import.meta.dirname, '../layer') + sep;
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
