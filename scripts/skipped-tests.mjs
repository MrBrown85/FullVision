// A reporter for the browser tests on GitHub (ci.yml, e2e and e2e-live): fails the run when a test skipped itself and
// e2e/skipped.js doesn't say why. On a pull request each test is on one machine alone, so it ran nowhere.
import { basename } from 'node:path';
import { SKIPPED } from '../e2e/skipped.js';

/** @param {string} file @param {string} title "group › title" inside a describe */
export const saysWhy = (file, title) =>
  Object.keys(SKIPPED[file] ?? {}).some(known => title === known || title.startsWith(`${known} › `));

export default class SkippedTests {
  /** @param {unknown} _ @param {import('@playwright/test/reporter').Suite} suite */
  onBegin(_, suite) {
    this.suite = suite;
  }

  /** @param {import('@playwright/test/reporter').FullResult} result */
  onEnd({ status }) {
    if (status !== 'passed') return undefined; // red already, and what never got its turn counts as skipped
    const found = (this.suite?.allTests() ?? [])
      .filter(test => test.outcome() === 'skipped' || test.results.at(-1)?.status === 'skipped') // or on its retry
      .map(test => [basename(test.location.file), test.titlePath().slice(3).join(' › ')])
      .filter(([file, title]) => !saysWhy(file, title));
    if (!found.length) return undefined;
    for (const [file, title] of found)
      console.log(
        `::error::Skipped itself, so nothing ran it: ${file} › ${title}. Run it, or say why in e2e/skipped.js.`,
      );
    return { status: /** @type {const} */ ('failed') };
  }
}
