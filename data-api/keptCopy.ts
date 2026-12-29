// The copy of a class kept on this device, which opens it with no internet. A download that ends while saves are waiting
// keeps none, as it may lack them (shared/class-state.ts, commitClassCopy), and the checks after it hear only that nothing
// has changed. So once the saves have gone the class is downloaded once more, whole: what is kept then has them.
import { onChange } from './changes.ts';
import './layer.ts';
import { onCopyNotKept } from '../shared/class-state.ts';
import { _classVersion } from '../shared/data-class-bundle.ts';
import { _hasUnsentWrites } from '../shared/data-class-loading.ts';
import { _handleExternalCourseUpdate } from '../shared/data-server-changes.ts';
import { _initPromise } from '../shared/data-state.ts';

/** The most times a class is downloaded for this in one visit: each can end while the teacher is saving again, and a
 * device may refuse every copy. After that the next whole download, whatever asks for it, keeps the class as usual. */
const MOST = 3;
const tries = new Map<string, number>();

/** Waiting for the saves to go. Almost always empty, and then nothing here listens or asks anything. */
const waiting = new Set<string>();
let stop: (() => void) | null = null;

async function download(id: string): Promise<void> {
  tries.set(id, (tries.get(id) ?? 0) + 1);
  // Asked while the load that kept none is still ending, the class would be answered with that same load.
  if (_initPromise?._cid === id) await _initPromise.catch(() => {});
  // With no version to name, the server answers with the whole class. One that fails isn't asked for again from here.
  Reflect.deleteProperty(_classVersion, id);
  await _handleExternalCourseUpdate(id, 'gradebook'); // once typing rests. The sync dot says how it went
}

function whenSent(): void {
  if (_hasUnsentWrites()) return;
  stop?.();
  stop = null;
  const now = [...waiting];
  waiting.clear();
  for (const id of now) download(id).catch(() => {});
}

onCopyNotKept(id => {
  if ((tries.get(id) ?? 0) >= MOST) return;
  waiting.add(id);
  stop ??= onChange(whenSent);
});
