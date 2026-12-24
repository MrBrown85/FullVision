/** When main may skip the Mac app's check after a merge (scripts/mac-repeat.mjs, .github/workflows/ios.yml): only on the
    word of a green Mac job of that pull request, on the same files. Everything else runs it. */
import { describe, expect, it } from 'vitest';
import { standsOn } from '../scripts/mac-repeat.mjs';

const TREE = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const URL = 'https://github.com/o/r/actions/runs/7';

/** GitHub, with one run that passed on TREE unless a case says otherwise. */
function github({ from = {}, run = {}, mac = {}, artifacts } = {}) {
  const made = { id: 7, head_sha: HEAD, repository_id: 1, head_repository_id: 1, ...from };
  const answers = {
    [`artifacts?name=mac-app-passed-${TREE}&per_page=100`]: { artifacts: artifacts ?? [{ workflow_run: made }] },
    'runs/7': { path: '.github/workflows/ios.yml', event: 'pull_request', head_sha: HEAD, html_url: URL, ...run },
    'runs/7/jobs?per_page=100': {
      jobs: [
        { name: 'iphone-app', conclusion: 'success' },
        { name: 'mac-app', conclusion: 'success', ...mac },
      ],
    },
  };
  return path => answers[path] ?? { artifacts: [] };
}
const asks = (given, merge = {}) => standsOn({ tree: TREE, head: HEAD, ...merge }, github(given));

describe('the Mac job after a merge', () => {
  it('stands on the pull request’s own green one, on the same files', () => {
    expect(asks()).toEqual({ run: URL });
  });

  it.each([
    ['the merge’s files differ', {}, { tree: 'c'.repeat(40) }],
    ['no Mac job passed on them', { artifacts: [] }, {}],
    ['the job was another pull request’s', { from: { head_sha: 'd'.repeat(40) } }, {}],
    ['the name came from a fork', { from: { head_repository_id: 2 } }, {}],
    ['another workflow left the name', { run: { path: '.github/workflows/ci.yml' } }, {}],
    ['the run was not a pull request’s', { run: { event: 'workflow_dispatch' } }, {}],
    ['the Mac job was run again and failed', { mac: { conclusion: 'failure' } }, {}],
    ['the Mac job was skipped', { mac: { conclusion: 'skipped' } }, {}],
    ['the commit is not a merge', {}, { head: '' }],
  ])('runs when %s', (_, given, merge) => {
    expect(asks(given, merge)).toEqual({ why: expect.any(String) });
  });

  it('goes by the last run of several', () => {
    const run = id => ({ workflow_run: { id, head_sha: HEAD, repository_id: 1, head_repository_id: 1 } });
    expect(asks({ artifacts: [run(6), run(7), run(5)] })).toEqual({ run: URL });
  });
});
