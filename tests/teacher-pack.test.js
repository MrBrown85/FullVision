/**
 * The iPhone teacher app's engine (docs/plans/swift-teacher-app-plan.md, Stage 1; docs/decisions/
 * 2026-12-19-teacher-app-web-data-layer.md): the phone page's data layer and shared/calc.ts, packed by
 * scripts/build-teacher-pack.mjs and run with only what the app gives Apple's JavaScript engine.
 * - Its grades are the golden grades (tests/fixtures/golden-grades.json), for Demo Mode's class made by the web's own
 *   Demo Mode and for a class loaded from the server as the web page loads it.
 * - A mark saved offline is kept through a restart and sent once when the phone is back online; in Demo Mode it is
 *   kept and nothing is sent.
 * - A page of work added offline does the same: kept through a restart, uploaded once, handed in, then let go.
 * - An assessment made on the phone's New Assessment offline does too, with what was chosen on the form.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { FROZEN_AT } from './helpers/golden-grades.js';
import { syntheticClass } from './eval-fixture.js';
import { addGoldenReaders, fakeHost, golden, openApp, runPack, serverWith, settle } from './helpers/teacher-pack.js';

// Demo Mode's two sample recordings (shared/seed-recordings.ts, DEMO_REC_SOLO and DEMO_REC_GROUP).
const RECORDINGS = ['sci8a22', 'sci8a23'];
const MARK = ['2026-12-19', 'summative', ''];
// Demo Mode: no one signed in, and any request is a fault.
function demoHost() {
  const host = fakeHost();
  host.signedIn = false;
  return host;
}

function gradesDiffer(ctx, cid, name) {
  addGoldenReaders(ctx);
  const now = ctx.canonical(ctx.recordClass(cid).record, '');
  return ctx.differences(golden(name), JSON.parse(JSON.stringify(now)));
}

// A cell scored by competency: the first piece of work with no rubric (a rubric piece is scored by its criteria).
const firstCell = (ctx, cid) => {
  const a = ctx.getAssessments(cid).find(x => !x.rubricId && !ctx.isPointsScored(x));
  return { sid: ctx.getStudents(cid)[0].id, aid: a.id, tid: a.tagIds[0] };
};
const scoreOf = (ctx, cid, { sid, aid, tid }) =>
  (ctx.getScores(cid)[sid] || []).find(e => e.assessmentId === aid && e.tagId === tid);

describe('the teacher app engine', () => {
  it('keeps an observation for those it was saved for when one fails, and sends only the rest again', async () => {
    const { ctx } = await runPack({ host: demoHost() });
    const told = [];
    ctx.Sentry = { captureException: failure => told.push(failure) }; // as the app gives it (Engine+Host.swift)
    await ctx.FullVisionTeacher.startDemo();
    const cid = 'sci8';
    const [one, two] = ctx.getStudents(cid).map(student => student.id);
    const theirs = sid => ctx.getStudentQuickObs(cid, sid).filter(({ text }) => text === 'Led the lab');
    const note = { type: null, context: null, tagIds: [], assessmentId: null, mapLineId: null, sentence: null };
    const about = { classId: cid, studentIds: [], workId: null, canChange: true };
    const { phoneSent, readPhoneStarters } = ctx.FullVisionRules;

    // The second student's list can't be added to.
    const whole = ctx.getQuickObs(cid)[two];
    ctx.getQuickObs(cid)[two] = Object.freeze([...whole]);
    const sent = phoneSent({ about, text: 'Led the lab', note, studentIds: [one, two] }, true);
    expect(sent).toMatchObject({ isDone: false, keepsStarter: false, draft: { text: 'Led the lab' } });
    expect([...sent.draft.studentIds]).toEqual([two]);
    expect(sent.problem).not.toBe('');
    expect(told).toHaveLength(1);

    ctx.getQuickObs(cid)[two] = whole;
    expect(phoneSent(sent.draft, sent.keepsStarter)).toMatchObject({ isDone: true, problem: '', draft: { text: '' } });
    expect([theirs(one).length, theirs(two).length]).toEqual([1, 1]);
    expect(readPhoneStarters(null).starters.filter(({ starter }) => starter.text === 'Led the lab')).toHaveLength(1);
  });

  it('asks for the students’ answers when a Profile opens, and shows About Me once they arrive', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    const question = { id: 'q-good', kind: 'text', prompt: 'What are you good at?', repeated_key: 'good_at' };
    host.answers.list_course_questionnaires = () => [
      { id: 'about', kind: 'about_me', title: 'About Me', is_on: true, questions: [question] },
    ];
    const { ctx } = await runPack({ host });
    await openApp(ctx, cid);
    const sid = ctx.getStudents(cid)[0].id;
    host.answers.list_course_responses = () => ({
      about: {
        [sid]: [{ id: 'r1', submitted_at: '2026-09-10T16:00:00Z', answers: { 'q-good': { text: 'Drawing' } } }],
      },
    });
    const asked = () => host.requests.filter(r => r.path.endsWith('/list_course_responses')).length;

    const profileOf = () => ctx.FullVisionRules.readPhoneProfile(cid, sid);
    ctx.navigator.onLine = false;
    ctx.FullVisionDoor.lookForSent(cid);
    expect(asked()).toBe(0);

    ctx.navigator.onLine = true;
    ctx.FullVisionDoor.lookForSent(cid);
    expect(profileOf().about.said).toHaveLength(0);
    for (let i = 0; i < 60 && !profileOf().about.said.length; i++) await settle(50);
    expect(host.changes.length).toBeGreaterThan(0);
    const { about } = profileOf();
    expect(JSON.parse(JSON.stringify(about.said))).toEqual([{ label: 'Good At', text: 'Drawing', isChip: false }]);
    expect(about.day).toContain('Sep');
    // Asked again as soon as it has them, it asks the server no more.
    ctx.FullVisionDoor.lookForSent(cid);
    expect(asked()).toBe(1);
  });

  it("gives Demo Mode's golden grades from the web's own seed", async () => {
    const { ctx } = await runPack({ now: FROZEN_AT, host: demoHost() });
    // Seeded as the golden file seeds it (tests/helpers/golden-grades.js, loadDemoClass), straight into the cache, so
    // its readers can turn the class's switches; the app's own start is the next test's.
    ctx.startDemoMode();
    await ctx._loadSeedScript();
    ctx.CURRICULUM_INDEX = ctx._CURRICULUM_DATA;
    ctx.seedIfNeeded();
    // As the golden file is made (tests/helpers/golden-grades.js, loadDemoClass): the sample quizzes and recordings
    // hold no score and are not part of the class these grades pin.
    ctx.saveAssessments(
      'sci8',
      ctx.getAssessments('sci8').filter(a => !/^sci8-quiz-/.test(a.id) && !RECORDINGS.includes(a.id)),
    );
    expect(gradesDiffer(ctx, 'sci8', 'demo-science-8')).toEqual([]);
  });

  it('gives the golden grades for a class loaded from the server', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const { ctx } = await runPack({ now: FROZEN_AT, host: serverWith(bundle) });
    await openApp(ctx, cid);
    expect(gradesDiffer(ctx, cid, 'eval-history-12')).toEqual([]);
  });

  it('keeps a mark saved offline through a restart and sends it once, back online', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    const storage = new Map();
    const first = (await runPack({ storage, host })).ctx;
    await openApp(first, cid);
    host.online = false;
    first.FullVisionTeacher.setOnline(false);
    const cell = firstCell(first, cid);
    first.upsertScore(cid, cell.sid, cell.aid, cell.tid, 3, ...MARK);
    await settle(50);

    const again = (await runPack({ storage, host })).ctx;
    again.FullVisionTeacher.setOnline(false);
    await openApp(again, cid);
    expect(scoreOf(again, cid, cell).score).toBe(3);
    expect(again.v2Queue.stats().queued).toBeGreaterThan(0);

    const sent = host.requests.length;
    host.online = true;
    again.FullVisionTeacher.setOnline(true);
    for (let i = 0; i < 60 && again.v2Queue.stats().queued > 0; i++) await settle(50);
    expect(again.v2Queue.stats().queued).toBe(0);
    const marks = host.requests.slice(sent).filter(r => r.path === '/rest/v1/rpc/upsert_tag_score');
    expect(marks.map(r => r.body)).toEqual([
      expect.objectContaining({ p_enrollment_id: cell.sid, p_assessment_id: cell.aid, p_tag_id: cell.tid, p_value: 3 }),
    ]);
  });

  it('opens the saved class at once with no connection, and asks for the class again once back online', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    const storage = new Map();
    await openApp((await runPack({ storage, host })).ctx, cid);
    const asked = name => host.requests.filter(r => r.path === '/rest/v1/rpc/' + name).length;

    host.online = false;
    const { ctx } = await runPack({ storage, host });
    const before = asked('list_teacher_courses');
    await openApp(ctx, cid);
    expect(ctx.getStudents(cid)).toHaveLength(bundle.gradebook.students.length);
    expect(asked('list_teacher_courses') - before).toBe(1); // no second, third and fourth try, 7 seconds in all
    expect(ctx.isSupabaseDegraded()).toBe(true);

    const classAsked = asked('get_class_bundle');
    host.online = true;
    ctx.FullVisionTeacher.setOnline(true);
    for (let i = 0; i < 60 && asked('get_class_bundle') === classAsked; i++) await settle(50);
    expect(ctx.isSupabaseDegraded()).toBe(false);
    expect(asked('get_class_bundle')).toBe(classAsked + 1);
  });

  it('is back within seconds when the device says online before anything answers, as a laptop just opened does', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    host.online = false;
    const { ctx } = await runPack({ host });
    ctx.FullVisionTeacher.setOnline(false);
    await openApp(ctx, cid);
    ctx.FullVisionTeacher.setOnline(true);
    await settle(300);
    host.online = true;
    for (let i = 0; i < 60 && ctx.isSupabaseDegraded(); i++) await settle(50);
    expect(ctx.isSupabaseDegraded()).toBe(false);
  });

  it('keeps a mark in Demo Mode through a restart and sends nothing', async () => {
    const storage = new Map();
    const host = demoHost();
    const first = (await runPack({ storage, host })).ctx;
    await first.FullVisionTeacher.startDemo();
    const cell = firstCell(first, 'sci8');
    const before = scoreOf(first, 'sci8', cell);
    const level = before && before.score === 2 ? 3 : 2;
    first.upsertScore('sci8', cell.sid, cell.aid, cell.tid, level, ...MARK);

    const again = (await runPack({ storage, host })).ctx;
    await openApp(again, 'sci8');
    expect(again.isDemoMode()).toBe(true);
    expect(scoreOf(again, 'sci8', cell).score).toBe(level);
    expect(again.v2Queue.stats().queued).toBe(0);
    expect(host.requests).toEqual([]);
  });

  // Two pages as the app hands them over: the pictures are its own files, and JavaScript has only their names.
  const PAGES = [1, 2].map(n => ({ hash: String(n).repeat(64), width: 1200, height: 1600, n }));
  const pagesOf = (ctx, host) =>
    PAGES.map(({ n, ...page }) => {
      const [blob, thumb] = ['page ' + n, 'small ' + n].map(words => {
        const name = host.files.put(Buffer.from(words).toString('base64'), 'image/jpeg');
        return ctx.FullVisionTeacher.file(name, words.length, 'image/jpeg');
      });
      return { ...page, blob, thumb };
    });
  const uploads = host => host.requests.filter(r => r.path.startsWith('/storage/v1/object/student-photos/'));

  it('keeps an assessment made offline through a restart, then sends it once with what was chosen', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    const storage = new Map();
    const first = (await runPack({ storage, host })).ctx;
    await openApp(first, cid);
    host.online = false;
    first.FullVisionTeacher.setOnline(false);

    const { FullVisionRules: form, FullVisionDoor: door } = first;
    const blank = { edit: '', rubric: '', competencies: [], assigned: '', due: '', isQuiz: false };
    const opened = form.formOpened({ classId: cid, ...blank });
    const category = opened.categories.at(-1).id;
    const competency = form.readFormChoosing('', []).folders[0].ones[0].id;
    // A competency is stored on the work as the tag in it.
    const stored = first.getSections(cid).find(s => s.id === competency).tags[0].id;
    form.formDid('title', 'Phone Lab');
    form.formDid('category', category);
    form.formDid('due', '2027-01-15');
    form.formDid('competencies', competency);
    await door.talkStep(form.formScoring('points'));
    form.formDid('points', '25');
    const { end } = await door.talkStep(form.formSaving('create'));
    expect(end).toMatch(/^saved /);
    await settle(50);

    const again = (await runPack({ storage, host })).ctx;
    again.FullVisionTeacher.setOnline(false);
    await openApp(again, cid);
    expect(again.getAssessments(cid).filter(a => a.title === 'Phone Lab')).toHaveLength(1);

    host.answers.create_assessment = () => 'dddddddd-0000-4000-8000-000000000001';
    host.online = true;
    again.FullVisionTeacher.setOnline(true);
    const sent = () => host.requests.filter(r => r.path.endsWith('/create_assessment'));
    await expect.poll(() => again.v2Queue.stats().queued, { timeout: 8000 }).toBe(0);
    const keys = new Set(sent().map(r => r.body.p_idempotency_key));
    expect(keys.size).toBe(1);
    expect(sent().at(-1).body).toMatchObject({
      p_title: 'Phone Lab',
      p_course_id: cid,
      p_category_id: category || null,
      p_due_date: '2027-01-15',
      p_max_points: 25,
      p_score_mode: 'points',
      p_tag_ids: [stored],
    });
  });

  it('keeps pages added offline through a restart, then uploads and hands them in once', async () => {
    const bundle = syntheticClass();
    const cid = bundle.gradebook.course.id;
    const host = serverWith(bundle);
    const storage = new Map();
    const first = (await runPack({ storage, host })).ctx;
    await openApp(first, cid);
    const { sid, aid } = firstCell(first, cid);
    const sub = 'bbbbbbbb-0000-4000-8000-000000000001';
    const ids = [1, 2].map(n => 'cccccccc-0000-4000-8000-00000000000' + n);
    host.answers.start_work_upload = () => ({
      result: 'ready',
      submission_id: sub,
      files: ids.map((id, i) => ({ file_id: id, page: i + 1, path: [cid, aid, sid, sub, id + '.jpg'].join('/') })),
    });
    host.answers.finish_work_upload = () => ({ result: 'sent' });

    host.online = false;
    first.FullVisionTeacher.setOnline(false);
    first.addStudentWorkPages(cid, sid, aid, pagesOf(first, host));
    await settle(50);
    expect(uploads(host)).toEqual([]);

    const again = (await runPack({ storage, host })).ctx;
    again.FullVisionTeacher.setOnline(false);
    await openApp(again, cid);
    await again.PhotoQueue.ready();
    expect(again.PhotoQueue.stats().queued).toBe(2);

    host.online = true;
    again.FullVisionTeacher.setOnline(true);
    for (let i = 0; i < 100 && host.files.bytes.size > 0; i++) await settle(50);
    expect(uploads(host).map(r => [r.path.split('/').pop(), r.file])).toEqual([
      [ids[0] + '.jpg', 'page 1'],
      [ids[0] + '-thumb.jpg', 'small 1'],
      [ids[1] + '.jpg', 'page 2'],
      [ids[1] + '-thumb.jpg', 'small 2'],
    ]);
    const handedIn = host.requests.filter(r => r.path === '/rest/v1/rpc/finish_work_upload');
    expect(handedIn.map(r => [r.body.p_submission_id, r.body.p_files.map(f => f.file_id)])).toEqual([[sub, ids]]);
    expect(again.PhotoQueue.stats().queued).toBe(0);
    expect(host.files.bytes.size).toBe(0);
  });

  describe('reads an address as a browser does', () => {
    const PARTS = 'href origin protocol username password host hostname port pathname search hash'.split(' ');
    let ctx;
    beforeAll(async () => {
      ({ ctx } = await runPack({ host: demoHost() }));
    });
    /** Its parts as given, then with the name and password taken out (bulletinLinkShown). Null when it is refused. */
    const read = (URL, address) => {
      try {
        const url = new URL(address);
        const given = PARTS.map(part => url[part]);
        [url.username, url.password] = ['', ''];
        return [given, PARTS.map(part => url[part])];
      } catch {
        return null;
      }
    };

    it.each([
      'https://www.example.com/news/story?id=12&page=2#top',
      'https://docs.example.com/a/b-c_d/edit?usp=sharing',
      'https://example.com/a?list[]=1|2&x={y}#a b',
      'https://example.com/a?b\\c#d\\e',
      'https://example.com?#',
      'HTTPS://WWW.Example.COM/Path',
      'https:example.com/a',
      'https:/example.com/a',
      'https:////example.com/a',
      'https:\\\\example.com\\a\\b',
      'https://example.com\\@example.org/a',
      'https://example.com\\.example.org/',
      'https://XN--cole-9oa.example.com/',
      'https://name@example.org/a',
      'https://name:word@example.org/a',
      'https://name:@example.org/a',
      'https://:word@example.org/a',
      'https://@example.org/a',
      'https://name@example.org:8443/a?b#c',
      'https://example.com/@name/a:b',
      'http://example.com:80/a',
      'https://example.com:443/a',
      'https://example.com:80/a',
      'https://example.com:/a',
      'https://example.com:0080/a',
      ' \u0001https://example.com/a\n',
      'ht\ntps://exam\tple.com/a\r\nb?c\td',
      'https://example.com/a/./b/../c/%2e%2E/d/..',
      'https://example.com/é/ü?ñ=ç#ö',
      'https://example.com/%zz%20/"<>^`{}|\'',
      // Half of a character that takes two.
      'https://example.com/a\ud83d/b',
      'https://example.com/a?b=\ude00&c',
      'http://127.0.0.1:8347/a',
      'http://localhost:8347/a',
    ])('%j', address => {
      const browser = read(URL, address);
      expect(browser).not.toBeNull();
      expect(read(ctx.URL, address)).toEqual(browser);
    });

    it('refuses what a browser does', () => {
      const none = ['', 'example.com', 'https://', 'https://name@', 'https://a b.com', 'https://example.com:65536'];
      for (const address of [...none, 'https://example.com:8a', 'https://[example.com]', 'https://256.1.1.1'])
        expect([address, read(URL, address), read(ctx.URL, address)]).toEqual([address, null, null]);
    });

    // A browser takes these. Here they are refused, since they could be read another way.
    it.each([
      ['letters outside a to z in the name, with no app to ask', 'https://école.example.com/'],
      ['a name in code beside letters outside a to z, with no app to ask', 'https://xn--cole-9oa.écoles.example.com/'],
      ['a name with a % in it', 'https://ex%61mple.com/'],
      ['a name with other marks in it', 'https://a!b.example.com/'],
      ['a number in place of a name, not written as four', 'http://127.1/'],
      ['a number in brackets', 'http://[::1]/'],
      ['a user name with other marks in it', 'https://a;b@example.com/'],
    ])('refuses %s', (_, address) => {
      expect(read(URL, address)).not.toBeNull();
      expect(read(ctx.URL, address)).toBeNull();
    });
  });

  it('reads a web address as a browser does, and fetches a picture for a screen to show', async () => {
    const host = demoHost();
    const { ctx } = await runPack({ host });
    const parts = u =>
      ['href', 'origin', 'protocol', 'username', 'hostname', 'port', 'pathname', 'search', 'hash'].map(k => u[k]);
    for (const address of [
      'https://www.CBC.ca',
      'http://example.com:80/a b/é?q=1&r=two words#part',
      'https://me:secret@example.com:8443/x',
      'https://phet.colorado.edu/sims/html/density/latest/density_en.html',
    ]) {
      expect(parts(new ctx.URL(address))).toEqual(parts(new URL(address)));
    }
    for (const bad of ['', 'density', 'https://', 'https://a b.com']) expect(() => new ctx.URL(bad)).toThrow();
    expect(ctx.bulletinLinkProblem('https://www.cbc.ca/news')).toBe('');

    host.pictures['/assets/sample-work/cell-lab-liam-1.jpg'] = 'a picture';
    const blob = await (await ctx.fetch('/assets/sample-work/cell-lab-liam-1.jpg')).blob();
    const name = ctx.URL.createObjectURL(new ctx.Blob([blob], { type: 'image/jpeg' })).replace('fullvision-file:', '');
    expect(host.files.text(name)).toBe('a picture');
    expect(host.requests).toEqual([]);
  });
});
