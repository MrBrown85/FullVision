// @ts-check
/* app-level.js — how old this copy of the app is, for the database (docs/plans/old-app-version-check-plan.md).

   Every call the Supabase client makes goes through appFetch, with this copy's number in a header. A database function
   whose old shape could not be kept refuses a lower number with a 503 (migrations/2026121720_app_too_old.sql).
   appFetch sees that answer before the code that asked does, and says `fv:app-old` on window: shared/app-old.js holds
   the outbox and reloads the page at a good moment. A page without that file (sign-in, the owner's health page) has
   nothing to hold and reloads here. */

/* Raise it, by one, only with a migration old copies must not save to (docs/migrations.md, "When the old shape can't be
   kept"). tests/app-level.test.js fails if a migration asks for more than this. */
export const FV_APP_LEVEL = 1;

const QUIET_MS = 2000; // a request that just ended may be followed by the next step of the same save
const RELOADED_FOR = 'fv-app-reloaded-for'; // in sessionStorage: the number this tab has already reloaded itself for

export const AppLevel = {
  /** The number a database function asked for, when this copy's is lower; 0 while none has. */
  needs: 0,
  /** Writes to the server on their way now, and when the last one ended. */
  sending: 0,
  endedAt: 0,
  /** Asks the server. The teacher's app puts one here that doesn't wait for ever (shared/in-time.ts). */
  fetch: (input: RequestInfo | URL, init: RequestInit): Promise<Response> => fetch(input, init),
  /** Reload, as the card's button does: set by shared/app-old.js. @type {(() => void) | null} */
  reload: null as (() => void) | null,
};

/** A write is on its way to the server, or one has only just ended. */
export const appSending = () => AppLevel.sending > 0 || Date.now() - AppLevel.endedAt < QUIET_MS;

/**
 * Counts a write until it ends, for one that does not go through the client.
 **/
export function countSend<T>(write: Promise<T>) {
  AppLevel.sending++;
  const ended = () => {
    AppLevel.sending--;
    AppLevel.endedAt = Date.now();
  };
  write.then(ended, ended);
  return write;
}

/** This tab has reloaded itself for the number asked for, or (with `note`) is about to. */
export function reloadedForLevel(note?: boolean) {
  try {
    if (note) sessionStorage.setItem(RELOADED_FOR, String(AppLevel.needs));
    return sessionStorage.getItem(RELOADED_FOR) === String(AppLevel.needs);
  } catch {
    return true; // cannot be noted, so it could reload for ever: the teacher does it
  }
}

/** The refusal's number, or 0 for any other 503.*/
async function refusedFor(answer: Response) {
  try {
    const said = await answer.json();
    return said.hint === 'fv_app_old' ? Number(said.details) || 0 : 0;
  } catch {
    return 0;
  }
}

/**
 * The client's fetch.
 **/
export async function appFetch(input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  const reads = /^(GET|HEAD)$/i.test((init && init.method) || 'GET') || /\/rpc\/(get|list)_/.test(String(input));
  const asked = AppLevel.fetch(input, init);
  const answer = await (reads ? asked : countSend(asked));
  if (answer.status !== 503) return answer;
  const needs = await refusedFor(answer.clone());
  // This copy is new enough for what is asked: an old save reached a stub. A reload can't help, so the outbox keeps it
  // and tries again, as for any 503.
  if (needs <= FV_APP_LEVEL || needs <= AppLevel.needs) return answer;
  AppLevel.needs = needs;
  if (window.dispatchEvent(new Event('fv:app-old', { cancelable: true })) && !reloadedForLevel()) {
    reloadedForLevel(true);
    location.reload();
  }
  return answer;
}

/** What the sync dot says while this copy is too old, or null (shared/data.js, getSyncDotState). */
export function appOldDotState() {
  if (!AppLevel.needs) return null;
  const waiting = window.v2Queue && window.v2Queue.stats().queued > 0;
  return {
    status: 'error',
    title: waiting ? 'FullVision was updated — reload to save your changes' : 'FullVision was updated — reload it',
  };
}
