#!/usr/bin/env node
// What a live run tells GitHub, shared by .github/workflows/live-site.yml and live-student.yml: one issue under a
// label, opened or updated when a run fails (naming each failing test with its first error line), closed when one
// passes. Both workflows call it, so the two never drift.
//
//   node scripts/live-report.mjs failure|success --label L --title T --what "what failed" [--reports a.json b.json]
//
// Reads Playwright's JSON reports and the run's GITHUB_* variables, and talks to GitHub through `gh`.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cell = s =>
  String(s)
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The text with every secret value of this run replaced by ***. GitHub hides secrets in logs but not in an issue
 * body or the step summary, and a failing test's first error line can quote what was typed or sent. A value
 * shorter than 6 characters is left: it would mask ordinary words.
 */
export function redact(text, env = process.env) {
  let out = String(text);
  for (const name of ['SUPABASE_KEY', 'TEST_USER_EMAIL', 'TEST_USER_PASSWORD']) {
    const value = env[name];
    if (value && value.length >= 6) out = out.split(value).join('***');
  }
  return out;
}

/** The failing tests of one Playwright JSON report, as { where, title, error } (the first error line only). */
export function failures(report) {
  const rows = [];
  const walk = (suite, path) => {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        if (test.status !== 'unexpected') continue;
        const failed = (test.results || []).find(r => r.error);
        rows.push({
          where: `${spec.file}:${spec.line}`,
          title: [...path, spec.title].join(' › '),
          error: cell(((failed && failed.error.message) || '').split('\n')[0]).slice(0, 200),
        });
      }
    }
    for (const child of suite.suites || []) walk(child, [...path, child.title]);
  };
  for (const file of report.suites || []) walk(file, []);
  return rows;
}

/** The Markdown table of failing tests, or a line saying the run failed outside the tests. */
export function table(rows) {
  if (!rows.length) return 'No failing test was recorded: the run failed outside the tests. Open the run log.\n';
  const lines = rows.map(r => `| \`${cell(r.where)}\` | ${cell(r.title)} | ${r.error} |`);
  return '| Spec | Test | Error |\n| --- | --- | --- |\n' + lines.join('\n') + '\n';
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();

function main(argv) {
  const [outcome, ...rest] = argv;
  const opt = {};
  const reports = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--reports') reports.push(...rest.slice(i + 1));
    else if (rest[i].startsWith('--')) opt[rest[i].slice(2)] = rest[++i];
  }
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha = '', GITHUB_STEP_SUMMARY: summary } = process.env;
  const run = `${process.env.GITHUB_SERVER_URL}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const open = () =>
    gh(
      'issue',
      'list',
      '--repo',
      repo,
      '--label',
      opt.label,
      '--state',
      'open',
      '--json',
      'number',
      '--jq',
      '.[].number',
    )
      .split('\n')
      .filter(Boolean);

  if (outcome === 'success') {
    for (const number of open()) {
      gh(
        'issue',
        'close',
        number,
        '--repo',
        repo,
        '--comment',
        `The live tests pass again at ${sha.slice(0, 7)}. Run: ${run}`,
      );
    }
    return;
  }
  if (outcome !== 'failure') throw new Error('Say failure or success.');

  const rows = [];
  for (const file of reports) {
    if (!existsSync(file)) continue;
    try {
      rows.push(...failures(JSON.parse(readFileSync(file, 'utf8'))));
    } catch (err) {
      console.log(`No results in ${file}: ${err.message}`);
    }
  }
  const failing = redact(table(rows));
  if (summary) appendFileSync(summary, `## ${opt.title}\n\n${failing}`);
  console.log(failing);
  const body = [
    `${opt.what} at ${sha.slice(0, 7)}.`,
    '',
    failing,
    `Run: ${run}`,
    'Screenshots of the failures are attached to the run for 14 days.',
    '',
    'This issue closes itself when the live tests pass again.',
  ].join('\n');
  const [number] = open();
  if (number) {
    gh('issue', 'comment', number, '--repo', repo, '--body', body);
  } else {
    gh('label', 'create', opt.label, '--repo', repo, '--color', 'd73a4a', '--description', opt.title, '--force');
    gh('issue', 'create', '--repo', repo, '--title', opt.title, '--label', opt.label, '--body', body);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
