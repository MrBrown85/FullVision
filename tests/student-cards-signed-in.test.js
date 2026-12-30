/**
 * Student cards for a signed-in teacher (shared/data-student-cards.ts, S0-W1
 * and S3-W1; the card-codes design, sections 2, 4, 7 and 8).
 *
 * The database cannot read a card's code. So making cards asks the
 * teacher-cards edge function with the teacher's own sign-in, one request_id
 * per press reused on a retry, never through the outbox; the reply's codes
 * are handed back and kept nowhere. The list (list_student_cards) keeps no
 * code or password, whether the server still sends them (today) or not
 * (after S3-M1). A lost reply is made good without the teacher.
 *
 * The real teacher-cards handler answers, over a stand-in database
 * (tests/helpers/fake-teacher-cards.js). What the screen does with each
 * answer is tests/student-cards-made.test.js; Demo Mode is
 * tests/student-cards-demo.test.js.
 */
import './setup.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass } from './helpers/pin-save-paths.js';
import {
  CODE,
  FN_URL,
  LIVE,
  LIVE_STUDENTS,
  TOKEN,
  UUID,
  after,
  cardKeys,
  cardsPage,
  everythingKept,
  passwordNotKept,
  signedIn,
  todays,
  until,
} from './helpers/student-cards-class.js';

cardsPage();

describe('a signed-in teacher: the list', () => {
  afterEach(() => {
    if (globalThis.__session) globalThis.__session.signOut();
    delete globalThis.__session;
  });

  it('today’s reply still carries the code and password: both are dropped as it arrives', async () => {
    const t = await signedIn({
      list: () => [todays(1, U(11)), todays(2, U(12), { check: 'password', password: '4821' })],
    });
    globalThis.__session = t.session;
    const keptBefore = everythingKept();
    const out = await listStudentCards(LIVE);
    expect(out.error).toBe(null);
    expect(out.data.map(c => c.id)).toEqual([U(901), U(902)]);
    out.data.forEach(c => {
      expect(c).not.toHaveProperty('code');
      expect(c).not.toHaveProperty('password');
      expect(c).not.toHaveProperty('seq');
    });
    expect(t.session.sent()).toEqual([['list_student_cards', { p_course_id: LIVE }]]);
    expect(cardKeys()).toEqual([]);
    expect(everythingKept()).not.toContain('K7M-4Q');
    passwordNotKept(keptBefore, '4821');
  });

  it('the reply after S3-M1 is kept as it is: card number, has_password, needs_new', async () => {
    const t = await signedIn({ list: () => [after(1, U(11), { seq: 2, has_password: true, needs_new: true })] });
    globalThis.__session = t.session;
    const out = await listStudentCards(LIVE);
    expect(out.data).toEqual([after(1, U(11), { seq: 2, has_password: true, needs_new: true })]);
  });

  it('a list that could not be read answers no data and its error', async () => {
    const t = await signedIn();
    globalThis.__session = t.session;
    t.session.fake.on('list_student_cards', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
    expect((await listStudentCards(LIVE)).data).toBe(null);
  });
});

describe('a signed-in teacher: making cards asks teacher-cards', () => {
  let t;
  afterEach(() => t && t.session.signOut());
  const firsts = ids => ids.map(enrollment_id => ({ enrollment_id, replaces: null }));

  it('one POST with the teacher’s own sign-in; the codes come back once and are kept nowhere', async () => {
    t = await signedIn();
    const warned = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation((...a) => warned.push(a));
    try {
      const keptBefore = everythingKept();
      const out = await makeStudentCards(LIVE, firsts([U(11), U(12), U(13)]));
      expect(out.error).toBe(null);
      expect(out.data.results.map(r => [r.enrollment_id, r.result, r.seq])).toEqual([
        [U(11), 'made', 1],
        [U(12), 'made', 1],
        [U(13), 'made', 1],
      ]);
      out.data.results.forEach(r => {
        expect(r.code).toMatch(CODE);
        expect(r.card_id).toBe(t.fn.live(r.enrollment_id).id);
      });
      // Avery has nothing on file: only her card carries a password.
      expect(out.data.results.map(r => typeof r.password)).toEqual(['undefined', 'string', 'undefined']);
      // The request: the function's address in Canada, the teacher's own token, a request id, and ids only.
      expect(t.fn.posts.length).toBe(1);
      const post = t.fn.posts[0];
      expect(post.url).toBe(FN_URL);
      expect(post.headers.authorization).toBe('Bearer ' + TOKEN);
      expect(post.headers.apikey).toBe('anon-key-for-tests');
      expect(Object.keys(post.body).sort()).toEqual(['course_id', 'items', 'request_id']);
      expect(post.body.course_id).toBe(LIVE);
      expect(post.body.request_id).toMatch(UUID);
      expect(post.body.items).toEqual(firsts([U(11), U(12), U(13)]));
      // No cache anywhere keeps the reply, and no cookie goes with it.
      expect(t.fetcher.inits.map(i => [i.method, i.cache, i.credentials])).toEqual([['POST', 'no-store', 'omit']]);
      // No RPC, nothing queued, nothing kept, nothing logged.
      expect(t.session.sent()).toEqual([]);
      expect(localStorage.getItem('fv-sync-queue-v1')).toBe(null);
      const password = out.data.results[1].password;
      const codes = out.data.results.map(r => r.code);
      codes.forEach(code => {
        expect(everythingKept()).not.toContain(code);
        expect(everythingKept()).not.toContain(code.replace('-', ''));
        expect(JSON.stringify(warned)).not.toContain(code);
      });
      passwordNotKept(keptBefore, password);
      expect(JSON.stringify(warned)).not.toContain(password);
      // The database was handed tags, never a code.
      expect(JSON.stringify(t.fn.db.state.handed)).not.toContain(codes[0].replace('-', ''));
    } finally {
      warn.mockRestore();
    }
  });

  it('a card is replaced by naming it; one another tab replaced first is changed and gets no code', async () => {
    t = await signedIn();
    const one = (await makeStudentCards(LIVE, firsts([U(11), U(12)]))).data.results;
    const two = (
      await makeStudentCards(LIVE, [
        { enrollment_id: U(11), replaces: one[0].card_id },
        { enrollment_id: U(12), replaces: null },
      ])
    ).data.results;
    expect(two.map(r => [r.result, r.seq || null])).toEqual([
      ['made', 2],
      ['changed', null],
    ]);
    expect(two[0].code).toMatch(CODE);
    expect('code' in two[1]).toBe(false);
    // Each press is a request of its own.
    expect(t.fn.posts[1].body.request_id).not.toBe(t.fn.posts[0].body.request_id);
  });

  it('a request that never arrived is sent again under the same request id, and makes each card once', async () => {
    t = await signedIn({ fetch: { fail: (post, n) => n === 1 } });
    const out = await makeStudentCards(LIVE, firsts([U(11)]));
    expect(out.data.results[0].code).toMatch(CODE);
    expect(t.fetcher.count()).toBe(2);
    expect(t.fn.posts.length).toBe(1);
    expect(t.fn.db.state.cards.length).toBe(1);
  });

  it('a reply lost on the way back: the retry is a replay with no codes, and the cards are asked for again', async () => {
    t = await signedIn({ fetch: { lose: (post, n) => n === 1 } });
    const out = await makeStudentCards(LIVE, firsts([U(11), U(12)]));
    expect(out.error).toBe(null);
    const [lost, retry, again] = t.fn.posts;
    expect(t.fn.posts.length).toBe(3);
    // The retry is the same request: the server answers what it did, with no codes.
    expect(retry.body).toEqual(lost.body);
    // Then a new request naming the cards the first one made.
    const firstCards = t.fn.db.state.cards.slice(0, 2);
    expect(again.body.request_id).not.toBe(lost.body.request_id);
    expect(again.body.items).toEqual(firstCards.map(k => ({ enrollment_id: k.enrollment_id, replaces: k.id })));
    // Fresh codes, for the live cards, numbered 2; the unprinted first cards are stopped.
    expect(out.data.results.map(r => [r.result, r.seq])).toEqual([
      ['made', 2],
      ['made', 2],
    ]);
    out.data.results.forEach(r => {
      expect(r.code).toMatch(CODE);
      expect(r.card_id).toBe(t.fn.live(r.enrollment_id).id);
    });
    expect(firstCards.every(k => k.stopped)).toBe(true);
  });

  it('if the second ask fails too, the cards are answered made with no code: unprinted, and nothing is said', async () => {
    t = await signedIn({ fetch: { lose: (post, n) => n === 1, fail: (post, n) => n >= 3 } });
    const out = await makeStudentCards(LIVE, firsts([U(11)]));
    expect(out.error).toBe(null);
    expect(out.data.results).toEqual([
      expect.objectContaining({ enrollment_id: U(11), result: 'made', card_id: t.fn.live(U(11)).id }),
    ]);
    expect(out.data.results[0].code).toBe(undefined);
  });

  it.each([
    [404, 'not_found'],
    [400, 'bad_request'],
    [500, 'server'],
    [421, 'wrong_region'],
  ])('a refusal (%i) answers no data and makes nothing', async (status, error) => {
    t = await signedIn({ fetch: { answer: () => ({ status, json: { ok: false, error } }) } });
    const out = await makeStudentCards(LIVE, firsts([U(11)]));
    expect(out.data).toBe(null);
    expect(out.error).toEqual({ status, error });
    expect(t.fn.db.state.cards).toEqual([]);
  });

  it('no connection at all: no data, after one retry', async () => {
    t = await signedIn({ fetch: { fail: () => true } });
    const out = await makeStudentCards(LIVE, firsts([U(11)]));
    expect(out).toEqual({ data: null, error: { status: 0, error: 'network' } });
    expect(t.fetcher.count()).toBe(2);
  });

  it('a sign-in that ran out is renewed once, and the same request is sent again', async () => {
    t = await signedIn();
    t.tokens[0] = 'an-expired-token-0123456789';
    const was = globalThis.refreshSupabaseSession;
    globalThis.refreshSupabaseSession = async () => ({ session: { access_token: TOKEN } });
    try {
      const out = await makeStudentCards(LIVE, firsts([U(11)]));
      expect(out.data.results[0].code).toMatch(CODE);
      expect(t.fn.posts.map(p => p.headers.authorization)).toEqual([
        'Bearer an-expired-token-0123456789',
        'Bearer ' + TOKEN,
      ]);
      expect(t.fn.posts[1].body).toEqual(t.fn.posts[0].body);
    } finally {
      globalThis.refreshSupabaseSession = was;
    }
  });

  it('only server ids are sent; a class whose student page is off is sent nothing', async () => {
    t = await signedIn();
    await makeStudentCards(LIVE, [
      { enrollment_id: U(11), replaces: null },
      { enrollment_id: 'slocal-1', replaces: null },
      { enrollment_id: U(12), replaces: 'c-local' },
    ]);
    expect(t.fn.posts[0].body.items).toEqual([{ enrollment_id: U(11), replaces: null }]);
    seedClass(LIVE, { students: LIVE_STUDENTS, courseConfigs: { return_grades: 'on_return' } });
    expect((await makeStudentCards(LIVE, firsts([U(11)]))).data).toBe(null);
    expect(t.fetcher.count()).toBe(1);
  });

  it('marking cards printed is mark_student_cards_printed, with a key and server ids only', async () => {
    t = await signedIn();
    const out = await markStudentCardsPrinted(LIVE, [U(901), 'not-a-card', U(902)]);
    expect(out.data.printed).toBe(2);
    const sent = t.session.fake.calls;
    expect(sent.map(c => c.name)).toEqual(['mark_student_cards_printed']);
    expect(Object.keys(sent[0].params).sort()).toEqual(['p_card_ids', 'p_idempotency_key']);
    expect(sent[0].params.p_card_ids).toEqual([U(901), U(902)]);
    expect(sent[0].params.p_idempotency_key).toMatch(UUID);
  });
});

describe('after the review', () => {
  it('a mark still waiting in the outbox from before a reload is laid over the list', async () => {
    const t = await signedIn({ list: () => [after(1, U(11)), after(2, U(12))] });
    try {
      localStorage.setItem(
        'fv-sync-queue-v1',
        JSON.stringify({
          entries: [
            {
              id: 'e1',
              endpoint: 'mark_student_cards_printed',
              payload: { p_card_ids: [U(901)] },
              created_at: '2026-11-12T19:30:00.000Z',
            },
          ],
        }),
      );
      const listed = (await listStudentCards(LIVE)).data;
      expect(listed.map(c => c.printed_at)).toEqual(['2026-11-12T19:30:00.000Z', null]);
    } finally {
      localStorage.removeItem('fv-sync-queue-v1');
      t.session.signOut();
    }
  });
});

describe('the three faults the review of S3-W1 left', () => {
  it('a mark kept on the device goes once the server shows the card printed, or the card is replaced', async () => {
    const t = await signedIn();
    try {
      // Make and Print, as the screen has it: the list, a card for each student, and the mark that they were printed.
      expect((await listStudentCards(LIVE)).data).toEqual([]);
      const asks = LIVE_STUDENTS.map(({ id }) => ({ enrollment_id: id, replaces: null }));
      const { results } = (await makeStudentCards(LIVE, asks)).data;
      markStudentCardsPrinted(
        LIVE,
        results.map(made => made.card_id),
      );
      expect(Object.keys(JSON.parse(localStorage.getItem('gb-cards-printed-here'))).length).toBe(3);
      // The server has the mark: its list shows the cards printed.
      await until(() => t.fn.cardsListed().every(c => !!c.printed_at), 'the server to have the mark');
      await listStudentCards(LIVE);
      expect(localStorage.getItem('gb-cards-printed-here')).toBe(null);
    } finally {
      t.session.signOut();
    }
  });
});

describe('a read and a press never cross', () => {
  it('data.js: a printed note is erased only by a read that began after it was made', async () => {
    const t = await signedIn();
    try {
      let land;
      t.session.fake.on('list_student_cards', () => new Promise(r => (land = r)));
      const reading = listStudentCards(LIVE);
      const began = Date.now();
      await until(() => land, 'the read to reach the database');
      await until(() => Date.now() > began, 'the clock to pass the read’s start');
      await markStudentCardsPrinted(LIVE, [U(901)]);
      land({ data: [], error: null });
      await reading;
      expect(Object.keys(JSON.parse(localStorage.getItem('gb-cards-printed-here')))).toEqual([U(901)]);
      // A read begun after the note, with no such card: it was replaced, and the note goes.
      const noted = Date.now();
      await until(() => Date.now() > noted, 'the clock to pass the note');
      t.session.fake.on('list_student_cards', () => ({ data: [], error: null }));
      await listStudentCards(LIVE);
      expect(localStorage.getItem('gb-cards-printed-here')).toBe(null);
    } finally {
      t.session.signOut();
    }
  });

  it('data.js: another tab’s printed notes survive this tab’s', async () => {
    const t = await signedIn();
    try {
      await markStudentCardsPrinted(LIVE, [U(901)]);
      // Another tab of the app writes its own note.
      const kept = JSON.parse(localStorage.getItem('gb-cards-printed-here'));
      kept[U(902)] = { at: new Date().toISOString(), cid: LIVE };
      localStorage.setItem('gb-cards-printed-here', JSON.stringify(kept));
      await markStudentCardsPrinted(LIVE, [U(903)]);
      expect(Object.keys(JSON.parse(localStorage.getItem('gb-cards-printed-here'))).sort()).toEqual([
        U(901),
        U(902),
        U(903),
      ]);
    } finally {
      t.session.signOut();
    }
  });
});
