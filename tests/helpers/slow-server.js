/**
 * The door's own files, on a server that answers each class as a test says: soon or late, a little at a time, with a
 * fault, or never. It stands under `fetch`, so the app's own limit on silence is what gives up. It keeps
 * the clock. One page a test file: the door is one to a page.
 */
import { vi } from 'vitest';
import { memoryStore } from '../../layer/memory-store.ts';

const HERE = 'https://made-up.test';
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));
const never = () => new Promise(() => {});

/** What a test says of a request: `takes` seconds; `is`: ok, lost, hang, or { code, status }. `trickles`: it comes a little
    each second all that time, and not all at the end. */
export const ok = (takes = 0.2) => ({ takes, is: 'ok' });
export const slowly = takes => ({ takes, is: 'ok', trickles: true });
export const lost = { takes: 0.1, is: 'lost' };
export const hang = { takes: 0, is: 'hang' };
export const coded = (code, status) => ({ takes: 0.1, is: { code, status } });

function bodyOf(text, { takes, trickles }) {
  if (!trickles) return text;
  const bytes = new TextEncoder().encode(text.padEnd(Math.ceil(takes), ' '));
  let at = 0;
  return new ReadableStream({
    async pull(controller) {
      await wait(1);
      const isLast = at + 1 >= takes;
      controller.enqueue(bytes.slice(at, isLast ? undefined : at + 1));
      if (isLast) controller.close();
      at++;
    },
  });
}

const landed = ({ p_changes: changes }) => ({
  number: 1,
  whole: false,
  outcomes: changes.map(({ id }) => ({ id, is: 'done', passedOver: [] })),
  things: changes
    .flatMap(({ edits }) => edits.filter(({ thing }) => thing === 'file'))
    .map(({ id }) => ({
      thing: 'file',
      id,
      fields: { here: true },
    })),
  marks: [],
  returns: [],
});

/** One page with these classes open. `how(who, nth)` says what becomes of a request: `who` is the class, or the call's name.
    `goesUp(moved)`: what becomes of a file, which says as it goes how much has. */
export async function openPage(classes, how, { store = memoryStore('made-up'), goesUp = async () => {} } = {}) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  const start = Date.now();
  const at = () => (Date.now() - start) / 1000;
  const page = { asked: [], inAt: {}, cameAt: {}, how, goesUp, uploads: 0 };
  const times = {};
  const whole = new Set();
  vi.stubGlobal('fetch', async (address, { body }) => {
    const name = address.split('/').at(-1);
    const sent = JSON.parse(body);
    const who = name === 'exchange' ? sent.p_class : name;
    times[who] = (times[who] ?? 0) + 1;
    page.asked.push({ who, at: at() });
    const now = page.how(who, times[who]);
    if (now.is === 'hang') return never();
    if (!now.trickles) await wait(now.takes);
    if (now.is === 'lost') throw new TypeError('Failed to fetch');
    if (now.is !== 'ok')
      return new Response(JSON.stringify({ code: now.is.code, message: 'x' }), { status: now.is.status });
    if (name === 'files_arrived') return new Response(JSON.stringify(sent.p_files.filter(id => whole.has(id))));
    const text = JSON.stringify(name === 'exchange' ? landed(sent) : []);
    const answer = new Response(bodyOf(text, now));
    for (const { edits } of name === 'exchange' ? sent.p_changes : []) page.inAt[edits[0].put] ??= at();
    void wait(now.trickles ? now.takes : 0).then(() => (page.cameAt[who] ??= at()));
    return answer;
  });
  vi.stubGlobal(
    'XMLHttpRequest',
    class {
      upload = {};
      status = 200;
      responseText = '{}';
      open(_method, address) {
        this.name = address.split('/').at(-1);
      }
      setRequestHeader() {}
      abort() {}
      send() {
        page.uploads++;
        page
          .goesUp(() => this.upload.onprogress())
          .then(() => {
            whole.add(this.name);
            this.onload();
          });
      }
    },
  );
  const { appFetch } = await import('../../shared/app-level.ts');
  const { session: calls } = await import('../../shared/session-calls.ts');
  const post = (path, body) => appFetch(HERE + path, { method: 'POST', body });
  calls.client = () => ({
    // As the client itself puts it: what never came has a message, and no code.
    rpc: (name, asks) =>
      post(`/rest/v1/rpc/${name}`, JSON.stringify(asks))
        .then(async answer => ({ answer, said: await answer.json() }))
        .then(
          ({ answer: { status, ok: isOk }, said }) =>
            isOk ? { data: said, error: null, status } : { data: null, error: said, status },
          ({ message }) => ({ data: null, error: { message, code: '' }, status: 0 }),
        ),
    storage: {
      from: () => ({
        upload: (name, data) =>
          post(`/storage/v1/object/work/${name}`, data).then(
            () => ({ error: null }),
            error => ({ error }),
          ),
      }),
    },
  });
  const [session, parts, sending, saving] = await Promise.all([
    import('../../door/session.ts'),
    import('../../door/parts.ts'),
    import('../../door/sending.ts'),
    import('../../door/saving.ts'),
  ]);
  const layer = parts.putTogether({
    teacher: 'teacher',
    server: session.server,
    store,
    door: session.files,
    changed: sending.sendSoon,
  });
  parts.openFor({ ...layer, classes: { read: () => [], refresh: () => session.server.classes() } });
  for (const id of classes) await layer.changes.open(id);
  sending.startSending();
  return Object.assign(page, {
    layer,
    store,
    sendNow: sending.sendNow,
    isInStep: sending.isInStep,
    at,
    mark: (classId, put) => layer.changes.add(classId, [{ student: 'ada', work: 'lab', part: 'comment', put }]),
    addFile: async (classId, id) => {
      await layer.files.keep([{ id, classId, data: new Blob(['a']) }]);
      layer.changes.add(classId, [{ thing: 'file', id, part: 'here', put: true }]);
    },
    /** Everything answers again, and what waited goes. */
    async heal() {
      page.how = () => ok();
      page.goesUp = async () => {};
      await page.go(70);
    },
    leave() {
      sending.stopSending();
      vi.clearAllTimers();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    },
    dot: () => saving.readSaving().words,
    timesAsked: (who, since = 0) => page.asked.filter(each => each.at >= since && (!who || each.who === who)).length,
    /** In small steps with a real pause between, as a stream takes longer over a piece than the clock would give it. */
    async go(seconds) {
      for (let left = Math.round(seconds * 1000); left > 0; left -= 250) {
        await vi.advanceTimersByTimeAsync(Math.min(left, 250));
        await new Promise(resolve => setImmediate(resolve));
      }
    },
  });
}
