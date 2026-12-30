// Says which browser tests that wait for the live data layer (e2e/waiting.js) passed tonight: node scripts/waiting-passes.mjs
// results.json. A notice on the nightly run, never a red one: one night can be luck, and one that passes again comes off.
import { appendFileSync, readFileSync } from 'node:fs';
import { testsIn } from './browser-results.mjs';

const tests = testsIn(JSON.parse(readFileSync(process.argv[2], 'utf8')));
const passed = tests.filter(({ status }) => status === 'expected').map(({ file, title }) => `${file} › ${title}`);

console.log(`${passed.length} of the ${tests.length} tests that wait passed.`);
for (const name of passed) {
  const said = name.replaceAll('%', '%25').replaceAll('\n', '%0A');
  console.log(`::notice title=A test that waits now passes::${said}. If it passes again, take it off e2e/waiting.js.`);
}
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Tests that wait for the live data layer\n\n${passed.length} of ${tests.length} passed.\n\n${passed.map(name => `- ${name}\n`).join('')}`,
  );
