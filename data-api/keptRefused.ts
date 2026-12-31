// Hears that the server refused work a teacher added (keptWork.ts), and keeps its pages. open.ts reads this file, so it is
// heard on whichever page is open, and so does the live site as it sends what waited (door/todaysWaiting.ts): without it the
// pages would go with nothing said.
import { noteChoice } from './changes.ts';
import { fieldsOf } from './check.ts';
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
// The phone app shows no kept work yet, so there a refusal still lets its pages go and says so on the sync dot.
if (!fieldsOf(window)['__MOBILE']) keptWork.keep = keep;
