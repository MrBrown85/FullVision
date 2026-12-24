// What the Mac's web view runs in the page of report sheets (scripts/build-door-pack.mjs): the web's own measuring.
import { readSides, readTalls } from '../../features/print-reports/web/readSides.ts';

Object.assign(globalThis, { readSides, readTalls });
