/**
 * The iPhone app's Demo Mode is the web page's (CLAUDE.md rule 4: Demo Mode is the only sample data).
 *
 * ios/StudentApp/Demo/demo.json is what student-submit would answer for Demo Mode's two classes, results included,
 * as they stand on one day, with Science 8's bulletins, what it takes and, for Work to Revise, its returned lab asked for again; the
 * app moves the dates to today. When the sample class, the grade math or the reply
 * changes, this fails: `npx vitest run tests/ios-demo-class.test.js -u` writes the file again.
 */
import { expect, it } from 'vitest';
import { CARD_ROUTES, cardReply } from '../supabase/functions/student-submit/card-routes.ts';
import { pageResults } from '../supabase/functions/student-submit/results.ts';
import { packedMath, pinClock } from './helpers/student-math.js';
import { openStudentPage } from './helpers/student-page-context.js';

const DAY = '2026-12-18';
const NOW = DAY + 'T20:00:00Z'; // noon in BC
const CLASSES = ['demo-cece', 'demo-cece-hum'];

it('ios/StudentApp/Demo/demo.json is Demo Mode’s class as the server would send it', async () => {
  const math = await packedMath({ now: NOW });
  const page = openStudentPage();
  pinClock(page.ctx, NOW);
  const known = {};
  let n = 0;
  const uuids = text => JSON.parse(text.replace(/"(demo-[^"]*)"/g, (_, v) => `"${uuid(v)}"`));
  const uuid = v => (known[v] = known[v] || '7e570000-0000-4000-8000-' + String(++n).padStart(12, '0'));
  const reply = (system, enrollment) => {
    const sent = cardReply(CARD_ROUTES.page, uuids(JSON.stringify(page.T.demoPage(system, enrollment))));
    const results = { ...pageResults(math, sent), math: 'demo' };
    // What only the web page reads (docs/api/student-app.json) stays out, so the app cannot come to lean on it.
    delete sent.learning;
    for (const a of sent.assessments) Object.assign(a, { grade: null, previous: null });
    return { ...sent, shape: 2, results };
  };
  // The web's samples of work (s/send.ts, workOf) and of a revision (s/feedback.ts), without its own pictures.
  const reply8 = page.T.demoPage('both', CLASSES[0]);
  const state = more => ({ demo: true, demoSend: true, demoSent: {}, reply: reply8, page: reply8, ...more });
  const noPictures = (k, v) => (/thumbs$|^teacher_pages$/.test(k) ? undefined : v);
  const handIn = more => {
    const work = page.T.workOf(state(more));
    work.assessments = work.assessments.filter(a => a.students_send !== 'nothing');
    const feedback = page.T.feedbackOf(state(more));
    feedback.assessments = feedback.assessments.filter(a => a.revision).map(a => ({ id: a.id, revision: a.revision }));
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
  const made = {
    madeOn: DAY,
    proficiency: CLASSES.map(c => reply('proficiency', c)),
    both: CLASSES.map(c => reply('both', c)),
    handIn: handIn({}),
    revise: handIn({ demoRevise: true }),
    bulletins: bulletins(),
  };
  expect(made.both.map(p => p.course.name)).toEqual(['Science 8', 'Humanities 8']);
  await expect(JSON.stringify(made, null, 1) + '\n').toMatchFileSnapshot('../ios/StudentApp/Demo/demo.json');
});
