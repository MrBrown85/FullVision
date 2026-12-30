// @ts-check
/* auth-check.ts — asking the sign-in's server: how long to wait for it, what its error says (the sign-in is over, or
   nothing about it), and a new token. For shared/supabase.ts. */

export function _isNetworkAuthError(error: B20AuthError | null | undefined) {
  if (!error) return false;
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return true;
  return /fetch|network|offline/i.test(error.message || '');
}

/* An auth error that says nothing about the session: the network, the
   Auth server's own trouble (5xx, 429, a reply that isn't JSON). The
   session may be fine; ask again. Any other error is the server saying
   the session is gone. */
export function _isPassingAuthError(error: B20AuthError) {
  if (_isNetworkAuthError(error)) return true;
  if (error.name === 'AuthUnknownError') return true;
  return error.status === 429 || (error.status as number) >= 500;
}

/* A new token when the server won't take the one this device thinks good (its clock is an hour slow). False: the
   sign-in is over. Throws when no answer came, which says nothing of the sign-in. */
export async function _renewSession(client: FvSupabase | null): Promise<boolean> {
  const answer = await client?.auth.refreshSession();
  if (answer?.error && _isPassingAuthError(answer.error)) throw new Error(answer.error.message);
  return Boolean(answer?.data?.session);
}

type TimedOut = { timedOut: true; data?: undefined; error?: undefined };
export type Within<T> = (Awaited<T> & { timedOut?: undefined }) | TimedOut;
/** Resolves with the call's result, or { timedOut: true } after ms. */
export function _within<T>(promise: PromiseLike<T>, ms: number): Promise<Within<T>> {
  return Promise.race([
    promise,
    new Promise(function (resolve: (v: TimedOut) => void) {
      setTimeout(function () {
        resolve({ timedOut: true });
      }, ms);
    }),
  ]) as Promise<Within<T>>;
}

/* Whether a new token took the place of one run out by the server's clock and not by this device's, which is slow. Only
   "expired" says that: a session ended elsewhere is "revoked" or not found. Throws when no answer came. */
export async function _renewIfExpired(error: B20AuthError | null, client: FvSupabase, ms: number): Promise<boolean> {
  if (!/expired/i.test(error?.message || '')) return false;
  const renewed = await _within(_renewSession(client), ms);
  if (typeof renewed === 'object') throw new Error('The renewal timed out');
  return renewed;
}
