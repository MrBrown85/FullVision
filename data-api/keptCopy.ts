// The copy of a class kept on this device, which opens it with no internet. A download that ends while saves are waiting
// keeps none, as it may lack them (shared/class-state.ts, commitClassCopy), and the checks after it hear only that nothing
// has changed. So once the saves have gone the class is downloaded once more, whole: what is kept then has them.
import { onChange } from './changes.ts';
import './layer.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _classMeta, _classVersion } from '../shared/data-class-bundle.ts';
import { _hasUnsentWrites, courseLoadFailed } from '../shared/data-class-loading.ts';
import { _handleExternalCourseUpdate } from '../shared/data-server-changes.ts';

/** Downloaded while saves were waiting. */
const unkept = new Set<string>();
/** This device won't keep a copy of these, so they aren't downloaded after every save. */
const refused = new Set<string>();

/** Downloaded since the page opened, with a record that names no copy. */
const hasNone = (id: string): boolean =>
  ClassCopies.cached(id) && !refused.has(id) && !ClassCopies.namesStore(id) && Boolean(_classMeta(id));

async function keep(id: string): Promise<void> {
  // With no version to name, the server answers with the whole class. Should that fail, so does every later check.
  Reflect.deleteProperty(_classVersion, id);
  await _handleExternalCourseUpdate(id, 'gradebook'); // once typing rests
  if (hasNone(id) && !_hasUnsentWrites() && !courseLoadFailed(id)) refused.add(id);
}

onChange(() => {
  if (_hasUnsentWrites()) {
    for (const id of Object.keys(_classVersion)) if (hasNone(id)) unkept.add(id);
    return;
  }
  const now = [...unkept];
  unkept.clear();
  for (const id of now) keep(id).catch(() => {}); // the sync dot says so
});
