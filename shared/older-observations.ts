// @ts-check
/* The notes older than the newest 500 a class opens with. The class bundle carries those 500 and the total. The older
   ones are fetched after the class is on screen and added to what is there, so one written in the meantime is kept.
   Until they are in, the class's saved record says they are owed (gb-bundle-meta, `olderFrom`): how many the bundle
   brought, or null when that was all. The number on this device can't say: a student who left takes theirs away, and
   notes are added and deleted. */
import { _classMeta, _saveClassMeta } from './data-class-bundle.ts';
import { _persistLoadedField } from './data-local-copies.ts';
import {
  _fetchObservationPages,
  _OBSERVATION_PAGE,
  _observationsPayloadToBlob,
  getQuickObs,
} from './data-observations.ts';
import { _refreshMustSkip } from './data-server-changes.ts';

/** What a class opens with, the newest. */
const NEWEST = 500;
/** What this page knows, also when the device had no room for the record. */
const owedHere: Record<string, number | null> = {};

function note(cid: string, olderFrom: number | null) {
  owedHere[cid] = olderFrom;
  _saveClassMeta(cid, { olderFrom });
}

/** How many of the class's notes came with it, when older ones are still owed. Null when none are. A copy saved before
 * this was kept can't say, so one with notes in it may owe some (_loadSavedCopy has that class downloaded in full). */
export function olderOwedFrom(cid: string): number | null {
  if (cid in owedHere) return owedHere[cid];
  const meta = _classMeta(cid);
  if (!meta) return null;
  if (meta.olderFrom !== undefined) return meta.olderFrom;
  return Object.values(getQuickObs(cid)).some(list => list.length) ? NEWEST : null;
}

/** For tests: as a page just opened, which knows only what is saved. */
export function forgetOlderHere() {
  for (const cid of Object.keys(owedHere)) delete owedHere[cid];
}

/** A class came: the notes it brought, and how many it has. */
export function noteOlderOwed(cid: string, payload: { observations?: unknown[]; total?: unknown }) {
  const loaded = (payload.observations || []).length;
  const isOwed = Number(payload.total) > loaded;
  note(cid, isOwed ? loaded : null);
  if (isOwed) _loadOlderObservations(cid, loaded);
}

export const _olderObservationsLoading: Record<string, Promise<void> | undefined> = {};
export function _loadOlderObservations(cid: string, loadedCount: number) {
  if (_olderObservationsLoading[cid]) return;
  const firstPage = Math.floor(loadedCount / _OBSERVATION_PAGE) + 1;
  _olderObservationsLoading[cid] = _fetchObservationPages(cid, firstPage)
    .then(pages => addOlder(cid, _observationsPayloadToBlob(pages, cid)))
    .catch(e => console.warn('Older observations failed to load for ' + cid + ':', e))
    .finally(() => {
      delete _olderObservationsLoading[cid];
    });
}

function addOlder(cid: string, older: Record<string, FvObservation[]>) {
  // The teacher changed the notes while the class was being read again: these are left out, and still owed.
  if (_refreshMustSkip(cid, 'observations')) return;
  const current = _cloneValue(getQuickObs(cid) || {}) || {};
  let isAdded = false;
  for (const [sid, list] of Object.entries(older)) {
    const have = new Set((current[sid] || []).map((ob: FvObservation) => ob && ob.id));
    const missing = list.filter(ob => !have.has(ob.id));
    if (!missing.length) continue;
    current[sid] = [...(current[sid] || []), ...missing];
    isAdded = true;
  }
  if (isAdded) _persistLoadedField(cid, 'observations', current);
  note(cid, null);
  if (isAdded && cid === getActiveCourse()) _invalidateAndRerender();
}

Object.assign(window, { _olderObservationsLoading, _loadOlderObservations });
