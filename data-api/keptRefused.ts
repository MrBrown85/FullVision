// Hears that the server refused work a teacher added (keptWork.ts), and keeps its pages: without it they would go with
// nothing said. Whichever page is open, so open.ts asks for it, and so does the live site as it sends what waited
// (door/todaysWaiting.ts).
import { noteChoice } from './changes.ts';
import './layer.ts';
import { _workUploads, _workUploadsSave, _workWriteLanded } from '../shared/data-student-work.ts';
import { _updateSyncIndicator } from '../shared/data-sync-status.ts';
import type { WorkAnswer } from '../shared/work-refused-keep.ts';
import { keptWork } from '../shared/work-refused-keep.ts';

/** The data layer has its own way with these: a full class, or no answer, is tried again by itself, and work whose place has
 * gone goes in as new. */
const GOES_AGAIN: readonly (string | undefined)[] = ['class_full', 'nothing_sent', undefined];

const keep = (key: string, answer: WorkAnswer): boolean => {
  const all = _workUploads();
  const upload = all[key];
  // Whatever is in by the time a Replace Them could go again may be work nobody has seen, so it never does.
  if (!upload || (upload.mode !== 'replace' && GOES_AGAIN.includes(answer?.result))) return false;
  delete upload.restarting;
  delete upload.server;
  const { result = '', room } = answer ?? {};
  Object.assign(upload, { kept: true, held: result === 'ready' || !result ? 'store_failed' : result, room });
  _workUploadsSave(all);
  _workWriteLanded(upload.cid);
  _updateSyncIndicator();
  noteChoice();
  return true;
};
/** From now on it does. Asked for by name, as each app starts: left to loading this file, it went with the last import of it
    (docs/testing.md, "What a build does by loading a file"). */
export const keepRefusedWork = (): void => {
  keptWork.keep = keep;
};
