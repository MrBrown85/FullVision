// Whether a merge to main needs the Mac app's quick check again (.github/workflows/ios.yml; Colin, Dec 23 2026: "Yes, the
// Mac job only"). It doesn't when its files are exactly those its pull request's Mac job passed on. iphone-app leaves an
// artifact named for the tree that job tested; anything missing, odd or unanswered means the check runs.
//
//   node scripts/mac-repeat.mjs     on main's merge commit: prints mac=true|false, and stands_on=<the run> with false
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const github = path => JSON.parse(run('gh', 'api', `repos/${process.env.GITHUB_REPOSITORY}/actions/${path}`));

/** The run the merge stands on, or why there is none.
    @param {{ tree: string, head: string }} merge its tree, and the pull request's last commit
    @param {(path: string) => any} ask GitHub's answer for a path under the repository's actions/ */
export function standsOn({ tree, head }, ask = github) {
  if (!/^[0-9a-f]{40}$/.test(tree) || !/^[0-9a-f]{40}$/.test(head)) return { why: 'this is not a merge' };
  const { artifacts } = ask(`artifacts?name=mac-app-passed-${tree}&per_page=100`);
  // A fork can name an artifact as it likes, so only this repository's own branches count.
  const [last] = artifacts
    .map(each => each.workflow_run)
    .filter(from => from.head_sha === head && from.head_repository_id === from.repository_id)
    .sort((a, b) => b.id - a.id);
  if (!last) return { why: `no Mac job of ${head.slice(0, 9)} passed on these files` };
  const from = ask(`runs/${last.id}`);
  if (
    from.path.split('@')[0] !== '.github/workflows/ios.yml' ||
    from.event !== 'pull_request' ||
    from.head_sha !== head
  )
    return { why: `run ${last.id} is not a pull request's` };
  const mac = ask(`runs/${last.id}/jobs?per_page=100`).jobs.filter(job => job.name === 'mac-app');
  if (mac.length !== 1 || mac[0].conclusion !== 'success') return { why: `run ${last.id} has no green Mac job` };
  return { run: from.html_url };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let found;
  try {
    found = standsOn({ tree: run('git', 'rev-parse', 'HEAD^{tree}'), head: run('git', 'rev-parse', 'HEAD^2') });
  } catch (error) {
    found = { why: error.message };
  }
  console.error(found.run ? `Same files as ${found.run}, where the Mac job passed.` : `The Mac job runs: ${found.why}`);
  console.log(found.run ? `mac=false\nstands_on=${found.run}` : 'mac=true');
}
