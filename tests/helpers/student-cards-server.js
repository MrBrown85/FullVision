/**
 * A stand-in server for the tests of students' cards on Class Settings' own screen (tests/student-cards-made.test.js,
 * tests/student-cards-leaving.test.js).
 *
 * It makes cards with the real teacher-cards handler (fake-teacher-cards.js), which keeps a code's tag and never the code.
 * It answers today's names (list_student_cards…) and the new database's (class_cards…, database/functions/card.sql), so
 * the same press can be tried through data-api/cards.ts and data-api/cards.ts. Nothing here loads teacher/.
 */
import { codeTag } from './card-key-fake.js';
import { fakeTeacherCards } from './fake-teacher-cards.js';

const TOKEN = 'teacher-access-token-0123456789';
const URL = 'https://sb.test/functions/v1/teacher-cards?forceFunctionRegion=ca-central-1';
export const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const CLASS = uuid(1);
export const student = (n, firstName, lastName) => ({ id: uuid(n), firstName, lastName, dateOfBirth: '2012-03-04' });

/** Something held back until `go()`. */
export function gate() {
  let go;
  const opened = new Promise(resolve => (go = resolve));
  return { opened, go };
}

/* How many requests are being answered now. One held back by a gate isn't: it moves when the test says. */
let answering = 0;
async function whileHeld(hold) {
  answering -= 1;
  try {
    return await hold;
  } finally {
    answering += 1;
  }
}
const counted =
  answer =>
  async (...given) => {
    answering += 1;
    try {
      return await answer(...given);
    } finally {
      answering -= 1;
    }
  };

/** Until nothing is being answered and the page has had time to draw what came. */
export async function settle() {
  for (let quiet = 0; quiet < 12; quiet = answering ? 0 : quiet + 1) await new Promise(done => setTimeout(done, 1));
}

const asNewLayer = row => ({
  id: row.id,
  student: row.enrollment_id,
  seq: row.seq,
  madeAt: row.created_at,
  printedAt: row.printed_at,
  openedAt: row.last_opened_at,
  lockedAt: row.locked_at,
  wrongTries: row.wrong_tries,
  wrongThisWeek: row.wrong_tries_7d,
  worksUntil: row.works_until,
  needsNew: row.needs_new,
});

/** What the database's functions answer: [what a test calls it, how]. */
const functionsOf = ({ fn, list, unlock, locked }) => ({
  list_student_cards: ['read', () => list()],
  class_cards: ['read', () => list().map(asNewLayer)],
  mark_student_cards_printed: ['printed', ({ p_card_ids }) => fn.markPrinted(p_card_ids)],
  cards_were_printed: ['printed', ({ p_cards }) => void fn.markPrinted(p_cards)],
  unlock_student_card: ['unlock', ({ p_card_id }) => unlock([p_card_id])],
  unlock_all_student_cards: ['unlock', () => unlock([...locked])],
  unlock_cards: ['unlock', ({ p_cards }) => unlock(p_cards)],
});

function clientOf(functions, faults) {
  return {
    auth: { getSession: async () => ({ data: { session: { access_token: TOKEN } }, error: null }) },
    rpc: counted(async (name, params) => {
      const [kind, answer] = functions[name] ?? [];
      if (!kind) return { data: null, error: null };
      // A read finds what was so when it was asked, however late its answer comes. A write lands when it is let through.
      const found = kind === 'read' ? answer(params) : null;
      if ((await whileHeld(faults[kind]?.())) === 'refused')
        return { data: null, error: { code: 'P0001', message: 'no' } };
      return { data: found ?? answer(params), error: null };
    }),
  };
}

/** The teacher-cards function over the internet. */
function internet(fn, faults) {
  let n = 0;
  return counted(async (url, { headers, body }) => {
    if (String(url) !== URL) throw new TypeError('Failed to fetch: not the teacher-cards function');
    n += 1;
    const [turn, post] = [n, { url, headers, body }];
    await whileHeld(faults.holdSend?.(turn));
    if (faults.fail?.(turn)) throw new TypeError('Failed to fetch');
    const { status, json } = await (faults.answer?.(post, turn) ?? fn.respond(post));
    await whileHeld(faults.holdReply?.(turn));
    if (faults.lose?.(turn)) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
  });
}

/** `faults`, set as a test goes. Of the function, by the request's turn: `fail` (it never arrives), `lose` (its reply
 * doesn't), `answer`, `holdSend`, `holdReply`. Of the database: `read`, `printed`, `unlock`, each waited for before it
 * answers, and refused if they say 'refused'. */
export async function cardServer(students) {
  const fn = await fakeTeacherCards({
    course: CLASS,
    students: students.map(({ id, firstName, dateOfBirth }) => ({ id, first: firstName, birthday: dateOfBirth })),
    tokens: [TOKEN],
  });
  const [faults, codes, locked] = [{}, [], new Set()];
  const respond = fn.respond;
  fn.respond = async post => {
    const said = await respond(post);
    codes.push(...(said.json.results ?? []).flatMap(({ code }) => code ?? []));
    return said;
  };
  const list = () =>
    fn.cardsListed().map(row => (locked.has(row.id) ? { ...row, locked_at: row.created_at, wrong_tries: 5 } : row));
  const unlock = ids => ids.forEach(id => locked.delete(id));
  const live = ({ id }) => fn.live(id)?.id ?? null;
  return {
    fn,
    faults,
    client: clientOf(functionsOf({ fn, list, unlock, locked }), faults),
    fetch: internet(fn, faults),
    lock: each => locked.add(live(each)),
    isLocked: each => locked.has(live(each)),
    /** What each request for cards that arrived asked. */
    requests: () => fn.posts.map(({ body }) => body),
    /** The student's one card that works. */
    live,
    isPrinted: each => list().some(card => card.id === live(each) && card.printed_at !== null),
    /** Every code it has made: none may be kept. */
    codes,
    /** Whose page a code opens now, or null. */
    opens: code =>
      fn.db.state.cards.find(card => card.code_hmac === codeTag(code) && !card.stopped)?.enrollment_id ?? null,
    /** Cards made somewhere else: before this page was opened, or in another tab. */
    async give(whose, isPrinted = true) {
      for (let at = 0; at < whose.length; at += 250) {
        const items = whose.slice(at, at + 250).map(each => ({ enrollment_id: each.id, replaces: live(each) }));
        const body = JSON.stringify({ course_id: CLASS, request_id: crypto.randomUUID(), items });
        await respond({ url: URL, headers: { authorization: 'Bearer ' + TOKEN }, body });
        fn.posts.pop();
      }
      list();
      if (isPrinted) fn.markPrinted(whose.map(live));
    },
  };
}
