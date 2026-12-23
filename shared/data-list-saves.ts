// @ts-check
/* data-list-saves.js — the saves of one list, each handed to the outbox when
   it is made. A plain script: it loads beside shared/data.js on every page
   that loads that.

   Units, the category list, rubrics and the learning map are each saved as a
   list, compared with a baseline: what the server holds, as far as this page
   knows. A save used to wait in memory for the one before it to land, so a
   second edit made while the first waited was not in the outbox until then,
   and a page closed first lost it (offline: Add Module, type its name, close
   the tab).

   Now every write of a save is in the outbox before the call that made the
   save returns (_runListSave). It can be, because a row whose create still
   waits is named by its local id (_createQueued, shared/data-map-helpers.js),
   and the outbox sends the writes to one record in order. The baseline moves
   when the save is handed over, to the list the server will hold once
   everything handed over has landed, so the next save sends only what
   changed since.

   The baseline at any moment takes some saves as landed: the ones handed
   over and not yet settled (`assumes`). Each save remembers which ones the
   baseline before it took. If a save the baseline takes as landed fails, the
   baseline goes back to the one that save was made over (forgotten, when
   that was not known), and takes as landed what that one did. So the next
   save sends again what did not land: what it did when saves waited for one
   another. A save that fails after the baseline has gone back past it
   changes nothing. That copy can name a row by a local id the server has
   since answered, so a save never deletes a row its own list still holds.

   With no outbox a save still waits for the one before it: a write that
   names a local id cannot be held then. */

import { _isUuid } from './data-utilities.ts';

/**
 * One list's saves: how many are not yet settled, the latest turn, the turns the baseline takes as landed,
 * by turn the ones the baseline before that save took, and whether one has failed since nothing was out.
 **/
export const _listSaves: Record<
  string,
  { out: number; turn: number; assumes: number[]; saves: Record<number, number[]>; failed: boolean }
> = {}; // by 'field:cid'

export function _listSaveState(field: string, cid: string) {
  const key = field + ':' + cid;
  return _listSaves[key] || (_listSaves[key] = { out: 0, turn: 0, assumes: [], saves: {}, failed: false });
}

/**
 * Runs a list's save. With the outbox, now: `save` hands every write over
 * before its first await. The promise is done when this save and every one
 * before it has landed or failed, as `queues[cid]` always was.
 **/
export function _runListSave<T>(
  queues: Record<string, Promise<unknown>>,
  cid: string,
  save: () => T | Promise<T>,
): Promise<T> {
  const earlier = Promise.resolve(queues[cid]);
  if (_isDemoSession() || !_outbox()) return earlier.then(save);
  let next: Promise<T>;
  try {
    next = Promise.resolve(save());
  } catch (err) {
    next = Promise.reject(err);
  }
  // Read below, once the saves before it have settled. Until then a failure would count as unhandled.
  next.catch(function () {});
  const mine = () => next;
  return earlier.then(mine, mine);
}

/**
 * A save was handed over: `value` is the list the server will hold when it
 * has landed. Answers the save's turn.
 **/
export function _listSaveHandedOver(field: string, cid: string, value: unknown): number {
  const st = _listSaveState(field, cid);
  st.out += 1;
  st.turn += 1;
  st.saves[st.turn] = st.assumes;
  st.assumes = st.assumes.concat(st.turn);
  _rememberServerState(field, cid, value);
  return st.turn;
}

/**
 * A handed-over save landed (`ok`) or failed. `before`: the baseline it was
 * made over, undefined when there was none. `own`: for a list saved whole,
 * the list that landed.
 *
 */
export function _listSaveSettled(
  field: string,
  cid: string,
  turn: number,
  ok: boolean,
  before?: unknown,
  own?: unknown,
) {
  const st = _listSaveState(field, cid);
  const mine = st.saves[turn];
  if (!ok) st.failed = true;
  if (!ok && mine && st.assumes.indexOf(turn) >= 0) {
    if (before !== undefined) _rememberServerState(field, cid, before);
    else if ((_serverState as import('./data-server-baseline.ts').ServerStateByName)[field])
      delete (_serverState as import('./data-server-baseline.ts').ServerStateByName)[field][cid];
    st.assumes = mine; // none of these has failed: one that had would have taken the baseline back past this save
  } else if (ok && st.failed && own !== undefined) {
    _rememberServerState(field, cid, own); // the server holds this list
    st.assumes = [];
  }
  st.out = Math.max(0, st.out - 1);
  if (!st.out) Object.assign(st, { assumes: [], saves: {}, failed: false });
}

/**
 * Hands a save of rows over (_listSaveHandedOver) and settles it when its
 * writes have. Answers the save's turn once they have landed; throws what the
 * first to fail threw.
 *@param value the list the server will hold
 * @param before the baseline the save was made over, undefined when there was none
 **/
export function _listSaveSent(
  field: string,
  cid: string,
  value: unknown,
  before: unknown,
  writes: Promise<unknown>,
): Promise<number> {
  const turn = _listSaveHandedOver(field, cid, value);
  return writes.then(
    function () {
      _listSaveSettled(field, cid, turn, true);
      return turn;
    },
    function (err) {
      _listSaveSettled(field, cid, turn, false, before);
      throw err;
    },
  );
}

/** Is the save with this turn the last of its list: none handed over after it, and none still on its way?
 * Only then is a copy read from the server everything this page has saved.
 **/
export function _listSaveIsLast(field: string, cid: string, turn: number) {
  const st = _listSaveState(field, cid);
  return st.turn === turn && !st.out;
}

/* A rubric list as the server will hold it, for the baseline. upsert_rubric
   leaves out a competency the server does not have yet, and the rubric is
   sent again when that competency lands (_resendRubricLinks). The baseline
   leaves it out too: with it in, the re-key that follows would write the
   link into the baseline, and the rubric sent again would look unchanged. */
export function _rubricsAsSent(rubrics: FvRubric[] | null | undefined): FvRubric[] {
  const out: FvRubric[] = _cloneValue(rubrics) || [];
  out.forEach(function (r) {
    if (r && Array.isArray(r.tagIds)) r.tagIds = r.tagIds.filter(_isUuid);
    ((r && r.criteria) || []).forEach(function (c) {
      if (c && Array.isArray(c.tagIds)) c.tagIds = c.tagIds.filter(_isUuid);
    });
  });
  return out;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _listSaves,
  _runListSave,
  _listSaveHandedOver,
  _listSaveSettled,
  _listSaveSent,
  _listSaveIsLast,
  _rubricsAsSent,
});
