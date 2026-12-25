// The new app at an address of its own while it is built, open to FullVision's owner alone (app/netlify.toml). This keeps
// others out of an unfinished app. It guards no data: the server gives each teacher their own classes, wherever they ask.
import { fieldsOf } from './check.ts';
import './layer.ts';
import { session } from '../shared/session-calls.ts';

/** Whether this copy of the app is the one being tried (scripts/new-app-site.mjs). */
export const isTrial = (): boolean => fieldsOf(fieldsOf(globalThis)['__ENV'])['TRIAL'] === true;

const NOT_THE_OWNER = '42501';

/** Whether whoever is signed in may come in. Throws when the server can't say. */
export async function mayTry(): Promise<boolean> {
  if (!isTrial()) return true;
  // The owner's own counts, which the server gives to no one else (migrations/2026112604_owner_list_in_public.sql).
  const answer = await session.client()?.rpc('fv_owner_health', {});
  if (answer && !answer.error) return true;
  if (fieldsOf(answer?.error)['code'] === NOT_THE_OWNER) return false;
  throw new Error("FullVision couldn't check whether you may try the new version. Please try again.");
}
