/**
 * A browser run builds today's app unless every spec it names uses the new web app alone (scripts/new-app-only.mjs,
 * playwright.config.js). A spec wrongly taken for one of those would have no app to open, so the rule leans to building.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { newAppAlone, runsNewAppAlone } from '../scripts/new-app-only.mjs';

const SPECS = readdirSync('e2e').filter(file => file.endsWith('.spec.js'));
const text = file => readFileSync('e2e/' + file, 'utf8');
const ask = (...args) => runsNewAppAlone(['node', 'playwright', 'test', ...args], { ci: false });

const HEAD = "import { expect, test } from '@playwright/test';\nimport { NEW_APP } from './new-app.js';\n";
const OPENS = "await page.goto(NEW_APP + '/gradebook');\n";

describe('which specs need today’s app', () => {
  it('every spec that doesn’t import the new app’s address, and each that opens both', () => {
    const alone = SPECS.filter(file => newAppAlone(text(file)));
    expect(alone.filter(file => !text(file).includes("from './new-app"))).toEqual([]);
    expect(SPECS.filter(file => text(file).includes("from './new-app") && !alone.includes(file))).toEqual([
      'new-app-demo-left-early.spec.js',
      'new-download-all-my-data.spec.js',
      'new-gradebook-scores.spec.js',
      'new-gradebook-titles.spec.js',
      'new-grader-levels.spec.js',
      'new-student.spec.js',
    ]);
  });

  it('a new-app spec does, from the moment it uses today’s in any of these ways', () => {
    expect(newAppAlone(HEAD + OPENS)).toBe(true);
    const signedIn = "import { mockAuth, seedCourse } from './helpers.js';\n";
    expect(newAppAlone(HEAD + signedIn + OPENS)).toBe(true);
    for (const today of [
      "await page.goto('/gradebook');",
      'await page.goto(`/gradebook`);',
      "await page.goto(site + '/gradebook');",
      "await page.goto(\n  '/gradebook');",
      "await page.goto(today ? '/gradebook' : NEW_APP);",
      "await page.goto(NEW_APP ? '/gradebook' : '');",
      "await page.goto('http://localhost:8347/');",
      "test('x', async ({ baseURL }) => {});",
      "readFileSync('dist/sw.js');",
      "await page.route('/**', no);\nawait page.goto('/gradebook');\nawait page.route('**/x', no);",
      "const { open } = await import('./helpers.js');",
    ])
      expect(newAppAlone(HEAD + OPENS + today), today).toBe(false);
    for (const helper of [
      "import { gotoApp } from './helpers.js';\n",
      "import { gotoApp as open } from './helpers.js';\n",
      "import * as helpers from './helpers.js';\n",
      "import { appBooted } from './app-booted.js';\n",
      "import { builtFile } from '../scripts/e2e-build.mjs';\n",
    ])
      expect(newAppAlone(HEAD + helper + OPENS), helper).toBe(false);
  });

  it('a helper that opens today’s app through another counts, one beside it doesn’t', () => {
    const files = {
      'both.js':
        "import { deep } from './deep.js';\nconst inner = page => deep(page);\nexport const opens = page => inner(page);\nexport const waits = page => page;\n",
      'deep.js': "export async function deep(page) {\n  await page.goto('/gradebook');\n}\n",
    };
    const uses = name => newAppAlone(HEAD + `import { ${name} } from './both.js';\n` + OPENS, file => files[file]);
    expect(uses('opens')).toBe(false);
    expect(uses('waits')).toBe(true);
  });
});

describe('which runs build the new app alone', () => {
  it('one that names only its specs', () => {
    expect(ask('e2e/new-help.spec.js')).toBe(true);
    expect(ask('e2e/new-help.spec.js:66', 'frame.spec.js', '--workers=2', '--project=chromium')).toBe(true);
  });

  it('no other: nothing named, a folder, -g, one of today’s among them, a name that means more, or GitHub', () => {
    for (const args of [
      [],
      ['--project=webkit-new-app'],
      ['e2e'],
      ['e2e/'],
      ['new-'],
      ['-g', 'help'],
      ['e2e/new-help.spec.js', '-g', 'help'],
      ['e2e/new-help.spec.js', '--grep=help'],
      ['e2e/new-help.spec.js', '--workers', '2'],
      ['e2e/new-help.spec.js', '--ui'],
      ['e2e/new-help.spec.js', 'e2e/smoke.spec.js'],
      ['e2e/new-help.spec.js', 'e2e/new-gradebook-titles.spec.js'],
      ['report.spec.js'],
      ['e2e/no-such.spec.js'],
    ])
      expect(ask(...args), args.join(' ')).toBe(false);
    expect(runsNewAppAlone(['node', 'playwright', 'test', 'e2e/new-help.spec.js'], { ci: true })).toBe(false);
  });

  it('and the config builds by that rule', () => {
    const config = readFileSync('playwright.config.js', 'utf8');
    expect(config).toContain("process.env.FV_NEW_APP_ALONE = runsNewAppAlone(process.argv) ? '1' : '';");
    expect(config).toContain('!newAppAlone && {\n      // Build dist/');
  });
});
