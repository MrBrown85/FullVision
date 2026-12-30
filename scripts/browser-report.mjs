// The browser tests' one report on GitHub (ci.yml, e2e-report): node scripts/browser-report.mjs <red, green or cut off> <name>=<folder of blobs> …
// Merges each run's shards, and writes to the run's summary which specs failed or passed only on a retry, and what the live
// layer's translator left behind and was excused (e2e/translate/lost.js). failing-specs.md is the issue's own table.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { testsIn } from './browser-results.mjs';
import { saysWhy } from './skipped-tests.mjs';

const [result, ...asked] = process.argv.slice(2);
// oxlint-disable-next-line no-control-regex -- the colours a terminal would show
const cell = said =>
  String(said)
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();
const table = (heads, rows) =>
  [heads, heads.map(() => '---'), ...rows].map(row => `| ${row.join(' | ')} |`).join('\n') + '\n';

const [rows, skips, left] = [[], [], new Map()];
let summary = '## Browser tests\n\n';
for (const [name, folder] of asked.map(each => each.split('='))) {
  // Not asked for on a pull request.
  if (!existsSync(folder) || !readdirSync(folder).some(file => file.endsWith('.zip'))) continue;
  const [json, html] = [`${folder}/results.json`, `playwright-report/${folder}`];
  try {
    execFileSync('npx', ['playwright', 'merge-reports', '--reporter=html,json', folder], {
      stdio: 'inherit',
      env: {
        ...process.env,
        PLAYWRIGHT_JSON_OUTPUT_NAME: json,
        PLAYWRIGHT_HTML_OUTPUT_DIR: html,
        PLAYWRIGHT_HTML_OPEN: 'never',
      },
    });
  } catch (error) {
    summary += `${name}: no merged results (${cell(error.message)}).\n\n`;
    continue;
  }
  const { stats, suites } = JSON.parse(readFileSync(json, 'utf8'));
  summary += `${name}: ${stats.expected} passed, ${stats.unexpected} failed, ${stats.flaky} flaky, ${stats.skipped} skipped in ${Math.round(stats.duration / 60000)} min (all shards).\n\n`;
  for (const { status, file, line, title, results, annotations } of testsIn({ suites })) {
    for (const what of new Set(
      annotations.flatMap(({ type, description }) => (type === 'not carried' ? description : [])),
    ))
      left.set(what, [...(left.get(what) ?? []), `${file}:${line} ${title}`]);
    // Safari's machines run a test that the others do too, so there one may skip.
    if (name !== 'WebKit' && results.at(-1)?.status === 'skipped' && !saysWhy(file, title))
      skips.push([
        'Failed',
        name,
        `\`${file}:${line}\``,
        cell(title),
        'Skipped itself, and e2e/skipped.js doesn’t say why',
      ]);
    if (status !== 'unexpected' && status !== 'flaky') continue;
    const said = results.find(({ error }) => error)?.error.message ?? '';
    rows.push([
      status === 'flaky' ? 'Flaky' : 'Failed',
      name,
      `\`${file}:${line}\``,
      cell(title),
      cell(said.split('\n')[0]).slice(0, 160),
    ]);
  }
}

const outside = 'No failing spec was recorded: a shard failed outside the tests. Open the shard logs.\n';
// In a run that failed otherwise too, a test that never got its turn says it was skipped.
if (result === 'red' && !rows.some(([how]) => how === 'Failed')) rows.push(...skips);
rows.sort((one, other) => one.join().localeCompare(other.join()));
const failed = rows.filter(([how]) => how === 'Failed');
if (rows.length) summary += table(['Result', 'Run', 'Spec', 'Test', 'Error'], rows);
if (!failed.length)
  summary +=
    { red: `\n${outside}`, green: '\nEvery spec passed.\n' }[result] ??
    '\nA shard was cut off, so not every spec has a result.\n';
if (left.size) {
  summary +=
    '\n### Left behind on the live data layer\n\nThe live layer has no place for these, so a test that planted one ran without it (`e2e/translate/lost.js` says why each is no harm).\n\n';
  const all = [...left].sort(([, one], [, other]) => other.length - one.length);
  summary += table(
    ['What', 'Tests', 'One of them'],
    all.map(([what, tests]) => [`\`${cell(what)}\``, tests.length, cell(tests[0])]),
  );
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
// The issue lists only the specs that failed twice.
writeFileSync(
  'failing-specs.md',
  failed.length
    ? table(
        ['Run', 'Spec', 'Test', 'Error'],
        failed.map(([, ...rest]) => rest),
      )
    : outside,
);
