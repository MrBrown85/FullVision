/**
 * The iPhone app's Demo Mode is the web page's (CLAUDE.md rule 4: Demo Mode is the only sample data).
 *
 * ios/StudentApp/Demo/demo.json is what student-submit would answer for Demo Mode's two classes, results included,
 * as they stand on one day, with Science 8's bulletins, the web's split pair piece, what it takes, its reflections on feedback and, for Work to Revise, its returned lab asked for again; the
 * app moves the dates to today. When the sample class, the grade math or the reply
 * changes, this fails: `npx vitest run tests/ios-demo-class.test.js -u` writes the file again.
 */
import { expect, it } from 'vitest';
import { CARD_ROUTES, cardReply } from '../supabase/functions/student-submit/card-routes.ts';
import { feedbackResults, pageResults } from '../supabase/functions/student-submit/results.ts';
import { packedMath, pinClock } from './helpers/student-math.js';
import { openStudentPage } from './helpers/student-page-context.js';

const DAY = '2026-12-18';
const NOW = DAY + 'T20:00:00Z'; // noon in BC
const CLASSES = ['demo-cece', 'demo-cece-hum'];

/* The web's recording presets (#demo-card-rec-<preset>, s/rec-data.ts) as student-submit's rec and rec-feedback answer
   them, and for a returned one Science 8's page with its grade. A part someone else added since this student's last
   one is new (s/rec-data-live.ts): those the web marks new are dated after the student's own. Last, as each preset
   changes the page. */
async function recordings(page, reply, uuid) {
  const out = {};
  for (const preset of ['partner', 'sent', 'returned', 'revise', 'group']) {
    await page.start('#demo-card-rec-' + preset);
    const aid = page.ctx.RecStudent.DEMO_ID;
    const rec = await page.ctx.RecData.load(aid);
    const feedback = await page.ctx.RecData.feedback(aid);
    const part = (p, i) => ({
      id: p.id,
      name: p.name || null,
      by: p.by,
      speakers: p.speakers,
      ms: p.ms,
      keep: p.keep,
      peaks: p.peaks,
      mime: 'audio/mp4',
      at: p.isNew ? '2026-12-17T2' + (i % 10) + ':00:00Z' : p.at.replace('.000Z', 'Z'),
      state: 'ready',
      bytes: null,
    });
    out[preset] = {
      rec: {
        ok: true,
        assessment_id: uuid(aid),
        me: rec.me,
        status: rec.status,
        sent_at: rec.sentAt,
        sent_by: rec.sentBy,
        can_unsend: rec.canUnsend,
        target_ms: rec.targetMs,
        target_per: rec.targetPer,
        parts: rec.parts.map(part),
        members: rec.members,
        link: null,
        revise: rec.revise ? { revise_by: rec.revise.sendBy, what_to_fix: rec.revise.fix } : null,
        transcript: null,
        settings: {
          takes_recording: true,
          takes_link: true,
          minutes: rec.targetMs / 60000,
          per: rec.targetPer,
          open: rec.window !== 'closed',
          closes_on: rec.closesOn,
          late_now: rec.window === 'late',
          self_groups: false,
          self_group_max: null,
        },
      },
      feedback: { ok: true, returned: rec.status === 'returned' || rec.status === 'revise', ...feedback },
      page:
        preset === 'returned' || preset === 'revise'
          ? { both: reply('both', CLASSES[0]), proficiency: reply('proficiency', CLASSES[0]) }
          : null,
    };
  }
  return out;
}

it('ios/StudentApp/Demo/demo.json is Demo Mode’s class as the server would send it', async () => {
  const math = await packedMath({ now: NOW });
  const page = openStudentPage();
  pinClock(page.ctx, NOW);
  // The web's #demo-card-rec: one more piece, The Conscription Crisis, that takes a recording (s/rec.ts).
  await page.start('#demo-card-rec');
  const known = {};
  let n = 0;
  const uuids = text => JSON.parse(text.replace(/"(demo-[^"]*)"/g, (_, v) => `"${uuid(v)}"`));
  const uuid = v => (known[v] = known[v] || '7e570000-0000-4000-8000-' + String(++n).padStart(12, '0'));
  // With the web's #demo-card-split piece, Jigsaw, whose rows say You or Your Group (s/row-owner-demo.ts).
  const split = (pg, reply) => pg.ctx.RowOwnerDemo.page(reply, { hash: 'demo-card-split' });
  const sentOn = (pg, system, enrollment) =>
    cardReply(CARD_ROUTES.page, uuids(JSON.stringify(split(pg, pg.T.demoPage(system, enrollment)))));
  const reply = (system, enrollment, pg = page) => {
    const sent = sentOn(pg, system, enrollment);
    const results = { ...pageResults(math, sent), math: 'demo' };
    // What only the web page reads (docs/api/student-app.json) stays out, so the app cannot come to lean on it.
    delete sent.learning;
    for (const a of sent.assessments) Object.assign(a, { grade: null, previous: null });
    return { ...sent, shape: 2, results };
  };
  // The web's samples of work (s/send.ts, workOf) and of a revision (s/feedback.ts), without its own pictures.
  const state = (more, pg = page) => {
    const reply8 = pg.T.demoPage('both', CLASSES[0]);
    return { demo: true, demoSend: true, demoSent: {}, reply: reply8, page: reply8, ...more };
  };
  const noPictures = (k, v) => (/thumbs$|^teacher_pages$/.test(k) ? undefined : v);
  const handIn = (more, pg = page) => {
    const work = pg.T.workOf(state(more, pg));
    // What takes work, and what came back with pages in (s/feedback.ts, demoHandedIn), as the server lists them.
    work.assessments = work.assessments.filter(a => a.students_send !== 'nothing' || a.sent);
    const feedback = pg.T.feedbackOf(state(more, pg));
    // Reflect on Feedback is on, as at the web's #demo-card-reflect: Cece's question, its answer, and her plan.
    const kept = a => a.revision || a.reflection || a.marks;
    feedback.assessments = feedback.assessments
      .filter(kept)
      .map(a => ({ id: a.id, marks: a.marks ?? null, revision: a.revision ?? null, reflection: a.reflection ?? null }));
    return uuids(JSON.stringify({ work, feedback }, noPictures));
  };
  // Its bulletins (s/bulletins-demo.ts), their times as a clock in BC shows them wherever this runs.
  const inBC = iso => {
    const d = new Date(iso);
    const two = v => String(v).padStart(2, '0');
    const day = [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-');
    return `${day}T${two(d.getHours())}:${two(d.getMinutes())}:00-07:00`; // BC, all year
  };
  const bulletins = () => {
    const demo = page.ctx.StudentBulletinsDemo.demoAnswer('bulletins', {}, CLASSES[0]);
    const told = (k, v) => (k === 'paths' ? undefined : /_at$/.test(k) && v ? inBC(v) : v);
    return uuids(JSON.stringify(demo, told));
  };
  // Reflect's list, and the two that are open (s/questionnaire.ts; s/student.ts, demoData).
  const reflect = async () => {
    const { QUESTIONNAIRE_TEMPLATES } = await import('../shared/questionnaire-templates.ts');
    page.ctx.QUESTIONNAIRE_TEMPLATES = QUESTIONNAIRE_TEMPLATES;
    const isoDay = n => new Date(Date.parse(NOW) + n * 86400000).toISOString().slice(0, 10);
    const list = page.ctx.StudentPage.demoFormList(isoDay).questionnaires;
    const question = ({ id, kind, prompt, options, core_ids }) => ({ id, kind, prompt, options, core_ids });
    const open = list
      .filter(q => q.state === 'open')
      .map(q => {
        const { parts, context } = page.ctx.StudentPage.demoData(page.ctx.StudentPage.demoFormKind(q.id));
        const part = p => ({ id: p.id, kind: p.kind, title: p.title, theme: p.theme, grade: p.grade });
        return {
          ok: true,
          parts: parts.map(p => ({ ...part(p), questions: p.questions.map(question) })),
          context,
        };
      });
    return uuids(JSON.stringify({ list: { ok: true, questionnaires: list }, open }));
  };
  // Its sample quiz (s/quiz.ts), as the quiz route sends it in the sample's own order, and its picture's description.
  const quiz = () => {
    const { aid, tries, questions } = page.T.quizDemoSample();
    const sample = page.ctx.StudentQuizPicture.demo({ picture_id: questions.find(q => q.picture).picture });
    const asked = questions.map((q, n) => ({ ...q, number: n + 1 }));
    const text = JSON.stringify({ aid, tries, questions: asked, picture: { description: sample.description } });
    return uuids(text.replace(/"(dq\d+[-a-z0-9]*|dps\d+)"/g, '"demo-$1"')); // its own ids too, as the server's are
  };
  /* Work to Revise is the web's #demo-card-revise: the Cell Microscope Lab asked for again, and How Vaccines Work, whose
     revision came back. Its pages have that piece, and feedback has its Before and After as the server works it out. */
  const revisePage = openStudentPage();
  pinClock(revisePage.ctx, NOW);
  await revisePage.start('#demo-card-revise');
  const revised = () => {
    const sample = handIn({ demoRevise: true, demoReflect: true }, revisePage);
    const before = feedbackResults(math, { ok: true, ...sample.feedback }, sentOn(revisePage, 'both', CLASSES[0]));
    return { ...sample, feedback: { ...sample.feedback, shape: 2, results: { ...before, math: 'demo' } } };
  };
  // Cece's pages of each sample piece and the marks Ms. Rivera gave on them (s/feedback.ts, DEMO_MARKUP): none on a
  // piece set not to show them.
  const markup = () => {
    const pages = Object.entries(page.T.demoMarkup()).map(([id, s]) => [
      id,
      s.pages.map(pg => ({ image: pg.image.replace(/\.jpg$/, ''), marks: s.see ? pg.given : null })),
    ]);
    return uuids(JSON.stringify(Object.fromEntries(pages)));
  };
  const made = {
    madeOn: DAY,
    proficiency: CLASSES.map(c => reply('proficiency', c)),
    both: CLASSES.map(c => reply('both', c)),
    revisePages: {
      proficiency: CLASSES.map(c => reply('proficiency', c, revisePage)),
      both: CLASSES.map(c => reply('both', c, revisePage)),
    },
    handIn: handIn({ demoReflect: true }),
    revise: revised(),
    bulletins: bulletins(),
    reflect: await reflect(),
    quiz: quiz(),
    markup: markup(),
  };
  made.recording = await recordings(page, reply, uuid);
  expect(made.both.map(p => p.course.name)).toEqual(['Science 8', 'Humanities 8']);
  expect(Object.values(made.revise.feedback.results.before)[0].rows.length).toBeGreaterThan(0);
  await expect(JSON.stringify(made, null, 1) + '\n').toMatchFileSnapshot('../ios/StudentApp/Demo/demo.json');
});
