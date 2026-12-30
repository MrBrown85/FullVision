// A request that is given up on once nothing of it has moved for half a minute. One that is slow, and still comes or goes a
// little at a time, is left to it however long it takes.
const SILENT_AFTER = 30_000;

/** What the saving waits for, one after another, so one that hangs would hold up the rest. */
const IN_TURN = /\/rest\/v1\/rpc\/(exchange|me|my_classes|files_arrived)$|\/auth\/v1\/token/;
const FILE_UP = /\/storage\/v1\/object\/(?!sign|list|info)/;

/** By XMLHttpRequest, as fetch doesn't say how much of a file has gone. */
function putUp(address: string, { method, headers, body }: RequestInit, moved: () => void, cut: AbortSignal) {
  return new Promise<Response>((resolve, reject) => {
    const asked = new XMLHttpRequest();
    asked.open(method ?? 'POST', address);
    new Headers(headers).forEach((value, name) => asked.setRequestHeader(name, value));
    asked.upload.onprogress = asked.onprogress = moved;
    asked.onload = () => resolve(new Response(asked.responseText || null, { status: asked.status }));
    asked.onerror = () => reject(new TypeError('Failed to fetch'));
    cut.addEventListener('abort', () => asked.abort());
    asked.send(body as XMLHttpRequestBodyInit);
  });
}

/** Its answer is read to the end here, as it can stop half way. */
async function ask(input: RequestInfo | URL, init: RequestInit, moved: () => void, signal: AbortSignal) {
  const answer = await fetch(input, { ...init, signal });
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
  const address = String(input);
  const isFile = Boolean(init?.body) && FILE_UP.test(address);
  if (!isFile && !IN_TURN.test(address)) return fetch(input, init);
  const cut = new AbortController();
  let silence: ReturnType<typeof setTimeout> | undefined;
  const silent = new Promise<never>((_, reject) => {
    cut.signal.addEventListener('abort', () => reject(new TypeError('Failed to fetch: no answer in time')));
  });
  const moved = (): void => {
    clearTimeout(silence);
    silence = setTimeout(() => cut.abort(), SILENT_AFTER);
  };
  moved();
  try {
    const way = isFile ? putUp : ask;
    return await Promise.race([way(address, init, moved, cut.signal), silent]);
  } finally {
    clearTimeout(silence);
  }
}
