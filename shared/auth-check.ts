// @ts-check
/* auth-check.ts — asking the sign-in's server: how long to wait for it, what its error says (the sign-in is over, or
   nothing about it), and a new token. For shared/supabase.ts; and what a call's error says of the sign-in. */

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

/* Whether the server says the sign-in has ended. By its status or code: 401, our own functions' PT401, and PostgREST's for a
   token it won't take. By words only in its `message`: `details` and `hint` hold what was sent (PostgreSQL puts the whole
   refused row there) or the browser's own report of a lost connection, so a "401" in an id, or a teacher's "unauthorized",
   is not the server's. The outbox and every call ask here, so a save waits whenever the teacher is asked to sign in. */
export function _isSessionExpiredRpcError(err: RpcError | QueueError | null | undefined, status?: unknown) {
  if (!err) return false;
  if ([status, err.status, err.statusCode].some(each => Number(each) === 401)) return true;
  if (/^(401|PT401|PGRST30[123])$/.test(String(err.code ?? ''))) return true;
  return /jwt.*expired|session.*expired|refresh.*token|not authenticated|unauthorized|invalid jwt|auth session missing/i.test(
    err.message || '',
  );
}
