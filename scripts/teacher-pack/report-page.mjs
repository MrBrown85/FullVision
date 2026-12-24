// What the Mac's web view runs in the page of report sheets (scripts/build-door-pack.mjs): the web's own measuring.
import { readSides } from '../../features/print-reports/web/readSides.ts';

globalThis.readSides = readSides;
