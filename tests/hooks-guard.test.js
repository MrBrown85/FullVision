/**
 * scripts/hooks/guard.mjs is the PreToolUse hook that holds CLAUDE.md's hard
 * limits: nothing into production without Colin's "release", the live
 * database asks first, and no skipped checks or force-pushes to main. These
 * cases pin what it lets through. .githooks/ holds the rest, for everyone who
 * commits: the last cases make real commits in a repository of their own.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decide, isPlainRead, lastUserText, productionTouch } from '../scripts/hooks/guard.mjs';

const said = text => JSON.stringify({ type: 'user', message: { role: 'user', content: text } });
const toolResult = JSON.stringify({
  type: 'user',
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'release' }] },
});

function env(over = {}) {
  return {
    transcript: () => said('please tidy the memory'),
    branch: () => 'claude/some-branch',
    prBase: () => 'main',
    ...over,
  };
}
const bash = command => ({ tool_name: 'Bash', tool_input: { command } });
const decision = answer => answer && answer.hookSpecificOutput.permissionDecision;

describe("Colin's latest message", () => {
  it('skips tool results, app events and skill text', () => {
    const transcript = [
      said('Release it now'),
      toolResult,
      said('<ci-monitor-event>Auto-fix was enabled</ci-monitor-event>'),
      JSON.stringify({
        type: 'user',
        isMeta: true,
        message: { role: 'user', content: 'Base directory for this skill' },
      }),
    ].join('\n');
    expect(lastUserText(transcript)).toBe('Release it now');
  });

  it('reads a message sent as parts', () => {
    const parts = JSON.stringify({
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text: 'yes, release' }] },
    });
    expect(lastUserText(parts)).toBe('yes, release');
  });

  it('reads what he sent while Claude was working', () => {
    const sent = kind =>
      JSON.stringify({
        type: 'attachment',
        attachment: { type: 'queued_command', prompt: 'wait, not yet', origin: { kind } },
      });
    expect(lastUserText([said('Release it now'), sent('human')].join('\n'))).toBe('wait, not yet');
    expect(lastUserText([said('Release it now'), sent('task')].join('\n'))).toBe('Release it now');
  });

  it('reads his words after a reminder the app put before them', () => {
    const reminder = '<system-reminder>\nA session finished.\n</system-reminder>\n';
    expect(lastUserText([said('Release it now'), said(reminder + 'wait')].join('\n'))).toBe('wait');
  });
});

describe('production', () => {
  it('finds every way into production', () => {
    expect(productionTouch('gh pr create --base production --head main')).toBe('pr-create');
    expect(productionTouch('cd x && gh pr create --repo a/b --base=production --head release/abc')).toBe('pr-create');
    expect(productionTouch('git push origin main:production')).toBe('push');
    expect(productionTouch('git push origin abc123:refs/heads/production')).toBe('push');
    expect(productionTouch('gh pr merge 1911 --squash')).toBe('pr-merge:1911');
    expect(productionTouch('gh pr merge --squash')).toBe('pr-merge:');
    expect(productionTouch('gh pr merge --auto --merge 1911')).toBe('pr-merge:1911');
    expect(productionTouch('gh pr merge https://github.com/a/b/pull/1911 --merge')).toBe('pr-merge:1911');
    expect(productionTouch('gh pr create -B production --head main')).toBe('pr-create');
    expect(productionTouch('gh pr edit 5 --base "production"')).toBe('pr-create');
    expect(productionTouch('git -C ../other push origin production')).toBe('push');
    expect(productionTouch('FOO=1 git push origin "production"')).toBe('push');
  });

  it('leaves release branches and main alone', () => {
    expect(productionTouch('git push origin abc123:refs/heads/release/abc123')).toBe('');
    expect(productionTouch('gh pr create --base main --head claude/x')).toBe('');
    expect(productionTouch('git push -u origin claude/x')).toBe('');
  });

  it('refuses without "release" and allows with it', () => {
    const cmd = bash('gh pr create --base production --head main --title "Release"');
    expect(decision(decide(cmd, env()))).toBe('deny');
    expect(decide(cmd, env({ transcript: () => said('Release it now') }))).toBeNull();
  });

  it('checks which branch a merged PR goes into', () => {
    expect(decide(bash('gh pr merge 1904 --squash'), env())).toBeNull();
    expect(decision(decide(bash('gh pr merge 1905 --squash'), env({ prBase: () => 'production' })))).toBe('deny');
  });
});

describe('the live database', () => {
  const live = (tool, input) => ({
    tool_name: 'mcp__srv__' + tool,
    tool_input: { project_id: 'novsfeqjhbleyyaztmlh', ...input },
  });

  it('asks before a migration or an edge function deploy', () => {
    expect(decision(decide(live('apply_migration', { name: 'x', query: 'create table t()' }), env()))).toBe('ask');
    expect(decision(decide(live('deploy_edge_function', { name: 'student-submit' }), env()))).toBe('ask');
  });

  it('lets plain reads through and asks before anything that may write', () => {
    expect(decide(live('execute_sql', { query: 'select count(*) from course' }), env())).toBeNull();
    expect(decide(live('execute_sql', { query: 'with x as (select 1) select * from x' }), env())).toBeNull();
    expect(decision(decide(live('execute_sql', { query: 'update course set name = 1' }), env()))).toBe('ask');
    expect(
      decision(decide(live('execute_sql', { query: "select set_config('request.jwt.claims', '{}', true)" }), env())),
    ).toBe('ask');
    expect(isPlainRead('begin; set local role authenticated; select start_handout_upload()')).toBe(false);
  });

  it('leaves other projects (branches, local) alone', () => {
    const branch = {
      tool_name: 'mcp__srv__apply_migration',
      tool_input: { project_id: 'otherbranchref', query: 'drop table t' },
    };
    expect(decide(branch, env())).toBeNull();
  });
});

describe('skipped checks and force-pushes', () => {
  it.each([
    'git commit -n -m "x"',
    'git commit -nm "x"',
    'git commit -an -m "x"',
    'git -C ../other commit --no-verify -m "x"',
    'git -c core.hooksPath=/dev/null commit -m "x"',
    'git config core.hooksPath /dev/null',
    'git push -fu origin main',
  ])('refuses %s', command => {
    expect(decision(decide(bash(command), env()))).toBe('deny');
  });

  it.each([
    'git commit -m "take -n as a number"',
    'git commit -m "first line\n\ntake -n as a number"',
    'git commit -am "x"',
    'git push -n origin claude/x',
    'git config --get core.hooksPath',
    'git config core.hooksPath .githooks',
  ])('allows %s', command => {
    expect(decide(bash(command), env())).toBeNull();
  });

  it('refuses --no-verify', () => {
    expect(decision(decide(bash('git commit --no-verify -m "x"'), env()))).toBe('deny');
    expect(decision(decide(bash('git push --no-verify origin claude/x'), env()))).toBe('deny');
  });

  it('refuses a force-push to main or production, by name or from the branch checked out', () => {
    expect(decision(decide(bash('git push --force origin main'), env()))).toBe('deny');
    expect(decision(decide(bash('git push -f origin +abc:production'), env()))).toBe('deny');
    expect(decision(decide(bash('git push --force-with-lease'), env({ branch: () => 'main' })))).toBe('deny');
  });

  it('allows a force-push to a work branch', () => {
    expect(decide(bash('git push --force-with-lease origin claude/x'), env())).toBeNull();
  });
});

it('lets everyday commands through', () => {
  for (const command of ['ls', 'npm test', 'git status', 'git commit -m "x"', 'gh pr view 1 --json state']) {
    expect(decide(bash(command), env())).toBeNull();
  }
  expect(decide({ tool_name: 'Read', tool_input: { file_path: 'CLAUDE.md' } }, env())).toBeNull();
});

describe('the git hooks', () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-hooks-'));
  afterAll(() => fs.rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' });
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), text);
  };
  const commit = message => spawnSync('git', ['commit', '-m', message], { cwd: repo, encoding: 'utf8' });

  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  fs.symlinkSync(path.resolve('node_modules'), path.join(repo, 'node_modules'));
  fs.copyFileSync('.prettierrc', path.join(repo, '.prettierrc'));
  for (const folder of ['.githooks', 'scripts/hooks']) fs.cpSync(folder, path.join(repo, folder), { recursive: true });
  fs.copyFileSync('scripts/format-staged.sh', path.join(repo, 'scripts/format-staged.sh'));
  const TESTS = ['tests/a.test.js', 'x/tests/b.test.ts', 'ios/Tests/C.swift', 'e2e-visual/d.match.js'];
  for (const file of TESTS) write(file, '\n');
  git('add', ...TESTS);
  git('commit', '-qm', 'start');
  git('config', 'core.hooksPath', '.githooks');

  it.each(TESTS)('stop a commit that deletes %s and does not say why', file => {
    git('rm', '-q', file);
    expect(commit('Redraw').stderr).toContain(file);
    git('restore', '--staged', '--worktree', file);
  });

  it('make the door’s Swift again after a branch is checked out or merged, not a file', () => {
    const times = () => fs.readFileSync(path.join(repo, 'made.txt'), 'utf8').length;
    write('package.json', '{ "scripts": { "prepare": "node scripts/door-swift.mjs" } }');
    write('scripts/door-swift.mjs', "import fs from 'node:fs'; fs.appendFileSync('made.txt', 'x');");
    git('switch', '-qc', 'other');
    expect(times()).toBe(1);
    git('checkout', '--', TESTS[1]);
    expect(times()).toBe(1);
    git('commit', '-qm', 'more', '--allow-empty');
    git('switch', '-q', '-');
    git('merge', '-q', '--no-ff', '-m', 'merge', 'other');
    expect(times()).toBe(3);
  });

  it('let it through with the reason', () => {
    git('rm', '-q', TESTS[0]);
    expect(commit('Redraw\n\nTests removed: covered by x/tests').status).toBe(0);
  });

  it('format what is staged, and leave a file with other edits alone', () => {
    write('notes/a.js', 'const a={b:1}\n');
    write('notes/b.js', 'const a={b:1}\n');
    git('add', 'notes');
    write('notes/b.js', 'const a={b:2}\n');
    expect(commit('Notes').status).toBe(0);
    expect(git('show', 'HEAD:notes/a.js')).toBe('const a = { b: 1 };\n');
    expect(git('show', 'HEAD:notes/b.js')).toBe('const a={b:1}\n');
  });
});
