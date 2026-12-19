/**
 * The iPhone app's Demo Mode is the web page's (CLAUDE.md rule 4: Demo Mode is the only sample data).
 *
 * ios/StudentApp/Demo/demo.json is what student-submit would answer for Demo Mode's two classes, results included,
 * as they stand on one day; the app moves the dates to today. When the sample class, the grade math or the reply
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
  const uuid = v => (known[v] = known[v] || '7e570000-0000-4000-8000-' + String(++n).padStart(12, '0'));
  const reply = (system, enrollment) => {
    const text = JSON.stringify(page.T.demoPage(system, enrollment));
    const sent = cardReply(CARD_ROUTES.page, JSON.parse(text.replace(/"(demo-[^"]*)"/g, (_, v) => `"${uuid(v)}"`)));
    const results = { ...pageResults(math, sent), math: 'demo' };
    // What only the web page reads (docs/api/student-app.json) stays out, so the app cannot come to lean on it.
    delete sent.learning;
    for (const a of sent.assessments) Object.assign(a, { grade: null, previous: null });
    return { ...sent, shape: 2, results };
  };
  const made = {
    madeOn: DAY,
    proficiency: CLASSES.map(c => reply('proficiency', c)),
    both: CLASSES.map(c => reply('both', c)),
  };
  expect(made.both.map(p => p.course.name)).toEqual(['Science 8', 'Humanities 8']);
  await expect(JSON.stringify(made, null, 1) + '\n').toMatchFileSnapshot('../ios/StudentApp/Demo/demo.json');
});
