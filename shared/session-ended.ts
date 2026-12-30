// @ts-check
/* session-ended.ts — what a call's error says of the sign-in. A file of its own: the health page signs in and never asks. */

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
