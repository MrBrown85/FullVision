// @ts-check
/* dead-leftovers.js — three things an older build left on a teacher's device that nothing reads, removed from the
   device (the move to the server, Step 4a). Nothing on the server is deleted, and nothing here is removed while a
   save still waits in the outbox: the next start or class load removes it then.

   - A1: the nine old disposition ratings (`dims`) inside each term rating. The old questionnaire wrote them; they
     were never sent, and no screen, report or grade reads them. A class load saves the ratings without them.
   - I: the backups taken before old changes of shape (gb-mig-bak-…). Nothing reads them and nothing writes them
     any more. Removed at each start, in Demo Mode too.
   - J: each class's own sentence starters from before Oct 22 2026 (gb-obs-templates-<class>; never the teacher's
     list, gb-obs-templates-teacher). A starter the teacher's list lacks is added to it first; the class's lists
     are removed by a later class load, once the server's own list holds every one. Signed in only: in Demo Mode those lists are the only source of an old demo's starters.

   A plain script's worth of code in a module: it reads shared/data.js and its neighbours through their globals. */
import { ClassCopies } from './class-copies.js';

const BACKUPS = 'gb-mig-bak-';
const TEACHER = 'teacher';
/** @type {FvObsTemplate[] | null} the teacher's starters a class download brought, until that load ends */
let downloaded = null;

/** @param {{ text?: string } | null | undefined} t */
const wording = t =>
  String((t && t.text) || '')
    .trim()
    .toLowerCase();

export const DeadLeftovers = {
  /** A1: a class's term ratings as loaded, without the old `dims`. Changes `ratings` and returns it.
   * @template {Record<string, Record<string, any>>} T @param {T} ratings @returns {T} */
  withoutOldRatings(ratings) {
    if (_hasUnsentWrites()) return ratings;
    Object.keys(ratings || {}).forEach(sid =>
      Object.keys(ratings[sid] || {}).forEach(termId => {
        const rating = ratings[sid][termId];
        if (rating && typeof rating === 'object') delete rating.dims;
      }),
    );
    return ratings;
  },

  /** I: every backup, once the outbox has loaded and holds nothing. */
  backups() {
    const remove = () => {
      if (_hasUnsentWrites()) return;
      try {
        /** @type {string[]} */
        const found = [];
        for (let i = 0; i < localStorage.length; i++) {
          const name = localStorage.key(i);
          if (name && name.startsWith(BACKUPS)) found.push(name);
        }
        found.forEach(name => localStorage.removeItem(name));
      } catch (e) {
        /* storage unavailable: nothing to remove */
      }
    };
    const q = window.v2Queue;
    if (q && typeof q.whenLoaded === 'function') q.whenLoaded(remove);
    else remove();
  },

  /** J, first half: a class download's list of the teacher's starters, as the server sent it. Returns it.
   * @param {FvObsTemplate[]} list */
  fromServer(list) {
    downloaded = list;
    return list;
  },

  /** J: at the end of a class load. Only a load that downloaded the teacher's list acts, and only when it worked.
   * The class lists go once the server's own list holds every wording in them. Until then the missing ones are
   * added to the teacher's list and the class lists stay: a later load removes them, once the server shows them.
   * @param {string} cid the class that loaded */
  classStarters(cid) {
    if (_loadError[cid] || !downloaded) return;
    const server = downloaded;
    downloaded = null;
    if (!_writesEnabled() || _hasUnsentWrites()) return;
    const classes = ClassCopies.classes('obs-templates').filter(c => c !== TEACHER);
    if (!classes.length) return;
    const has = new Set(server.map(wording));
    const lacking = _foldClassStarters().filter(t => !has.has(wording(t)));
    if (!lacking.length) return classes.forEach(c => ClassCopies.remove('obs-templates', c));
    const mine = getObservationTemplates();
    const held = new Set(mine.map(wording));
    // A new id each: the row a class's starter had on the server went when the lists were merged.
    const add = lacking.filter(t => !held.has(wording(t))).map(t => Object.assign({}, t, { id: uid() }));
    if (add.length) saveObservationTemplates(null, mine.concat(add));
  },
};

// The bridge: the data layer's files and the tests read it as a global.
Object.assign(window, { DeadLeftovers });
