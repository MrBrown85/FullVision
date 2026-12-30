// A request that is given up on once nothing of it has come for half a minute. A slow answer that still comes a little at a
// time is left to it however long it takes. Files have no limit here.
const SILENT_AFTER = 30_000;
/** Bytes in a millisecond on very slow internet, 8 kB a second. fetch says nothing while a request goes up, so a large one,
    such as a class restored from a backup, is given the time that takes first. */
const SLOWEST = 8;

/** What the saving waits for, one after another, so one that hangs would hold up the rest. */
const IN_TURN = /\/rest\/v1\/rpc\/(exchange|me|my_classes|files_arrived)$|\/auth\/v1\/token/;

/** Its answer is read to the end here, as it can stop half way. */
async function ask(input: RequestInfo | URL, init: RequestInit, moved: () => void): Promise<Response> {
  const answer = await fetch(input, init);
  if (!answer.body) return answer;
  const reader = answer.body.getReader();
  const parts: BlobPart[] = [];
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    moved();
    parts.push(part.value);
  }
  const { status, statusText, headers } = answer;
  // An answer with nothing in it (204) may not be given even an empty body.
  return new Response(parts.length ? new Blob(parts) : null, { status, statusText, headers });
}

/** `fetch`, for the Supabase client. */
export async function fetchInTime(input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  if (!IN_TURN.test(String(input))) return fetch(input, init);
  const cut = new AbortController();
  const silent = new Promise<never>((_, reject) => {
    cut.signal.addEventListener('abort', () => reject(new TypeError('Failed to fetch: no answer in time')));
  });
  let silence: ReturnType<typeof setTimeout> | undefined;
  const giveUpIn = (milliseconds: number): void => {
    clearTimeout(silence);
    silence = setTimeout(() => cut.abort(), milliseconds);
  };
  const size = typeof init.body === 'string' ? new Blob([init.body]).size : 0;
  giveUpIn(SILENT_AFTER + size / SLOWEST);
  try {
    return await Promise.race([ask(input, { ...init, signal: cut.signal }, () => giveUpIn(SILENT_AFTER)), silent]);
  } finally {
    clearTimeout(silence);
  }
}
