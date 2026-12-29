/**
 * scripts/hooks/guard.mjs is the PreToolUse hook that holds CLAUDE.md's hard
 * limits: nothing into production without Colin's "release", the live
 * database asks first, and no skipped checks or force-pushes to main. These
 * cases pin what it lets through. .githooks/ holds the rest, for everyone who
 * commits: the last cases make real commits in a repository of their own.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decide, isPlainRead, lastUserText, lastUserTextIn, productionTouch } from '../scripts/hooks/guard.mjs';

const said = text => JSON.stringify({ type: 'user', message: { role: 'user', content: text } });
const toolResult = JSON.stringify({
  type: 'user',
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'release' }] },
});

function env(over = {}) {
  return {
    latest: () => 'please tidy the memory',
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

describe("Colin's latest message, read from the end of the log", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-log-'));
  afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));
  const log = path.join(folder, 'log.jsonl');
  const RELEASE = 'gh pr create --base production --head main';
  /** What the hook itself answers, run as Claude Code runs it. */
  const hook = (file, command = RELEASE) => {
    const input = JSON.stringify({ ...bash(command), transcript_path: file, cwd: folder });
    const { stdout } = spawnSync('node', ['scripts/hooks/guard.mjs'], { input, encoding: 'utf8' });
    return stdout ? decision(JSON.parse(stdout)) : 'allowed';
  };

  it('is the same wherever the pieces are cut', () => {
    const lines = [said('no'), said('Oui, relâche — é'), toolResult, toolResult, ''];
    fs.writeFileSync(log, lines.join('\n'));
    for (const size of [1, 2, 3, 7, 64, 100, 1000]) expect(lastUserTextIn(log, size)).toBe('Oui, relâche — é');
    fs.writeFileSync(log, said('the first line'));
    expect(lastUserTextIn(log, 5)).toBe('the first line');
    fs.writeFileSync(log, toolResult + '\n');
    expect(lastUserTextIn(log, 5)).toBe('');
  });

  it('must itself say release: an older message, or a file Claude read, does not count', () => {
    fs.writeFileSync(log, [said('Release it now'), said('wait, not yet'), toolResult].join('\n'));
    expect(hook(log)).toBe('deny');
    fs.writeFileSync(log, [said('wait'), said('Release it now'), toolResult].join('\n'));
    expect(hook(log)).toBe('allowed');
  });

  it('is found in a log too long to open whole', () => {
    // Empty space at the front, so it takes no room on the disk.
    const long = text => {
      fs.writeFileSync(log, '');
      fs.truncateSync(log, 1.5e9);
      fs.appendFileSync(log, ['', said(text), toolResult, ''].join('\n'));
    };
    long('Release it now');
    expect(hook(log)).toBe('allowed');
    long('carry on');
    expect(hook(log)).toBe('deny');
  });

  // Rows shaped as Claude Code writes them (December 2026), with made-up words.
  const user = (content, marks = { origin: { kind: 'human' }, turnOrigin: 'human' }) =>
    JSON.stringify({ type: 'user', isSidechain: false, ...marks, message: { role: 'user', content } });
  const midWork = (prompt, marks = { origin: { kind: 'human' } }) =>
    JSON.stringify({
      type: 'attachment',
      attachment: { type: 'queued_command', commandMode: 'prompt', prompt, ...marks },
    });
  const queue = (operation, content, reason) => JSON.stringify({ type: 'queue-operation', operation, content, reason });
  const text = words => ({ type: 'text', text: words });
  const picture = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AA' } };
  const artifact = title => `<artifact-view-context artifact="a1">\n${title}\n</artifact-view-context>\n`;
  const pasted = words => `<pasted_content id="p1">\n${words}\n</pasted_content id="p1">`;
  const reminder = words => `<system-reminder>\n${words}\n</system-reminder>\n`;
  const RELEASED = user('Release it now');
  /** What the hook answers after these rows. */
  const after = (...rows) => {
    fs.writeFileSync(log, [...rows, toolResult, ''].join('\n'));
    return hook(log);
  };

  it('reads what he sent mid-work as parts, with a picture or without', () => {
    expect(after(user('carry on'), midWork([text('Release it now')]))).toBe('allowed');
    expect(after(user('carry on'), midWork([picture, text('Release it now')]))).toBe('allowed');
    expect(after(RELEASED, midWork([picture, text('wait')]))).toBe('deny');
  });

  it('is never the summary of a long chat', () => {
    const summary = words => user(words, { isCompactSummary: true, turnOrigin: 'human' });
    expect(after(user('carry on'), summary('The next release waits for his word.'))).toBe('deny');
    expect(after(RELEASED, summary('The chat so far.'))).toBe('allowed');
  });

  it('is his own words beside what the app put in the same message', () => {
    for (const row of [user, midWork]) {
      for (const block of [artifact('Release plan'), pasted('Release plan'), reminder('Release plan')]) {
        expect(after(RELEASED, row(block + 'stop'))).toBe('deny');
        expect(after(RELEASED, row('stop ' + block))).toBe('deny');
        expect(after(user('carry on'), row(block + 'Release it now'))).toBe('allowed');
      }
      expect(after(RELEASED, row([text(reminder('Release plan')), text(artifact('Release plan') + 'stop')]))).toBe(
        'deny',
      );
      // A block that holds the mark of its own end, and one with no end.
      expect(after(RELEASED, row(artifact('x</artifact-view-context> release') + 'stop'))).toBe('deny');
      expect(after(RELEASED, row('stop <pasted_content id="p1">release'))).toBe('deny');
    }
  });

  it('is never a row the app or another session wrote', () => {
    const others = [
      { turnOrigin: 'host_synthetic' },
      { turnOrigin: 'auto_continuation', hostSaysNotTyped: true },
      { hostSaysNotTyped: true },
      { origin: { kind: 'peer' }, turnOrigin: 'peer' },
      { origin: { kind: 'task-notification' } },
    ];
    for (const marks of others) {
      expect(after(user('carry on'), user('Release it now', marks))).toBe('deny');
      expect(after(RELEASED, user('carry on', marks))).toBe('allowed');
    }
    expect(after(user('carry on'), midWork('Release it now', { origin: { kind: 'peer' }, isMeta: true }))).toBe('deny');
  });

  it('refuses when it can not tell who wrote the newest message', () => {
    // Sent from his phone, but the phone says he did not type it.
    const tapped = { origin: { kind: 'human' }, turnOrigin: 'human', hostSaysNotTyped: true, textNotTyped: true };
    for (const words of ['Release it now', 'carry on']) {
      expect(after(RELEASED, user(words, tapped))).toBe('deny');
      expect(after(RELEASED, user(words, { turnOrigin: 'sdk' }))).toBe('deny');
      expect(after(RELEASED, midWork(words, {}))).toBe('deny');
    }
  });

  it('refuses when his newest message has no words to read', () => {
    expect(after(RELEASED, user([picture]))).toBe('deny');
    expect(after(RELEASED, midWork([picture]))).toBe('deny');
    expect(after(RELEASED, user(pasted('Release plan')))).toBe('deny');
    expect(after(RELEASED, user('<command-message>news</command-message>\n<command-name>/news</command-name>'))).toBe(
      'deny',
    );
  });

  it('refuses while a message waits to be read', () => {
    expect(after(RELEASED, queue('enqueue', 'stop'))).toBe('deny');
    expect(after(RELEASED, queue('enqueue', artifact('x') + 'stop'))).toBe('deny');
    // A picture: the row holds no words.
    expect(after(RELEASED, queue('enqueue'))).toBe('deny');
    // The row does not say who wrote it.
    expect(after(user('carry on'), queue('enqueue', 'Release it now'))).toBe('deny');
    // The one taken was the app's, whichever came first.
    const event = '<task-notification>\ndone\n</task-notification>';
    expect(after(RELEASED, queue('enqueue', event), queue('enqueue', 'stop'), queue('dequeue'))).toBe('deny');
    expect(after(RELEASED, queue('enqueue', 'stop'), queue('enqueue', event), queue('dequeue'))).toBe('deny');
    expect(after(RELEASED, queue('dequeue'), queue('enqueue', 'stop'))).toBe('deny');
  });

  it('is not held up by a message that left the queue, or by the app’s own', () => {
    expect(after(queue('enqueue', 'Release it now'), queue('dequeue'), RELEASED)).toBe('allowed');
    const taken = queue('remove', 'Release it now', 'absorbed_mid_turn');
    expect(after(user('wait'), queue('enqueue', 'Release it now'), taken, midWork('Release it now'))).toBe('allowed');
    expect(after(RELEASED, queue('enqueue', 'stop'), queue('remove', 'stop'))).toBe('allowed');
    expect(after(RELEASED, queue('enqueue', '/model x'), queue('dequeue'))).toBe('allowed');
    for (const tag of ['task-notification', 'ci-monitor-event', 'agent-message', 'cross-session-message']) {
      expect(after(RELEASED, queue('enqueue', `<${tag} from="x">\nstop\n</${tag}>`))).toBe('allowed');
    }
  });

  it('refuses when the last line is half written, and reads it once it is whole', () => {
    const stop = user('stop');
    for (const cut of [1, stop.length - 4]) {
      fs.writeFileSync(log, [RELEASED, stop.slice(0, cut)].join('\n'));
      expect(hook(log)).toBe('deny');
    }
    // Claude Code finishes the line while the hook looks.
    fs.writeFileSync(log, [RELEASED, toolResult.slice(0, 40)].join('\n'));
    spawn('sh', ['-c', 'sleep 0.2; printf %s "$1" >> "$2"', 'sh', toolResult.slice(40) + '\n', log]);
    expect(hook(log)).toBe('allowed');
  });

  it('refuses when the log can not be read, or he has said nothing', () => {
    expect(hook(path.join(folder, 'none.jsonl'))).toBe('deny');
    expect(hook(undefined)).toBe('deny');
    fs.writeFileSync(log, toolResult);
    expect(hook(log)).toBe('deny');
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
    expect(decide(cmd, env({ latest: () => 'Release it now' }))).toBeNull();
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

// macOS checks a script the first time it runs, and these run new ones. On a very busy Mac one took 35 s.
describe('the hooks that make the door’s Swift', { timeout: 120_000 }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-swift-'));
  afterAll(() => fs.rmSync(home, { recursive: true, force: true }));
  const repo = path.join(home, 'repo');
  const SWIFT = 'ios/TeacherKit/Sources/TeacherKit/Door/Door+Made.swift';
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), text);
  };
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  const made = (at = repo) => fs.existsSync(path.join(at, SWIFT)) && fs.readFileSync(path.join(at, SWIFT), 'utf8');
  const BEFORE = "The door's Swift was not made: this commit is from before it was made here.";
  const NO_MODULES = /^The door's Swift was not made: there is no node_modules\..*$/;
  /** What a checkout that worked said of the Swift, a line at most. */
  const said = ({ status, stdout, stderr }) => {
    expect(status, stderr).toBe(0);
    const lines = (stdout + stderr).split('\n').filter(line => /door|hook/i.test(line));
    expect(lines.length).toBeLessThanOrEqual(1);
    return lines[0] ?? '';
  };

  fs.mkdirSync(repo);
  for (const args of [
    ['init', '-q', '-b', 'main'],
    ['config', 'user.name', 'Test'],
    ['config', 'user.email', 'test@example.com'],
    ['config', 'core.hooksPath', '.githooks'],
  ])
    git(...args);
  // Before the split the Swift was in git, and there were no such hooks.
  write(SWIFT, 'kept in git');
  git('add', '-A');
  git('commit', '-qm', 'before');
  git('branch', 'before');
  git('rm', '-q', SWIFT);
  for (const hook of ['post-checkout', 'post-merge']) {
    write('.githooks/' + hook, fs.readFileSync('.githooks/' + hook));
    fs.chmodSync(path.join(repo, '.githooks', hook), 0o755);
  }
  write('.gitignore', '*+Made.swift\nnode_modules\n');
  write('package.json', '{ "scripts": { "prepare": "node scripts/door-swift.mjs" } }');
  write(
    'scripts/door-swift.mjs',
    `import fs from 'node:fs';
     if (fs.existsSync('broken')) throw new Error('a door that cannot be read');
     fs.mkdirSync('${path.dirname(SWIFT)}', { recursive: true });
     fs.appendFileSync('${SWIFT}', 'made ');`,
  );
  git('add', '-A');
  git('commit', '-qm', 'after');
  fs.mkdirSync(path.join(repo, 'node_modules'));

  it('let a worktree of a commit from before the split be made', () => {
    const at = path.join(home, 'old');
    expect(said(git('worktree', 'add', '--detach', at, 'before'))).toBe(BEFORE);
    expect(made(at)).toBe('kept in git');
  });

  it('let a worktree of main be made, on a branch or detached, with no node_modules yet', () => {
    expect(said(git('worktree', 'add', '-b', 'new', path.join(home, 'new'), 'main'))).toMatch(NO_MODULES);
    expect(said(git('worktree', 'add', '--detach', path.join(home, 'scratch'), 'main'))).toMatch(NO_MODULES);
    expect(made(path.join(home, 'scratch'))).toBe(false);
  });

  it('let one worktree go from after the split to before it and back', () => {
    git('checkout', '-q', '-b', 'later');
    expect(made()).toBe('made ');
    said(git('checkout', 'before'));
    expect(made()).toBe('kept in git');
    expect(said(git('checkout', 'later'))).toBe('');
    expect(made()).toBe('made ');
  });

  it('make it again after a merge, and not after a file is checked out', () => {
    git('commit', '-qm', 'more', '--allow-empty');
    git('checkout', '-q', 'main');
    const was = made();
    said(git('checkout', '--', 'package.json'));
    expect(made()).toBe(was);
    said(git('merge', '--no-ff', '-m', 'merge', 'later'));
    expect(made()).toBe(was + 'made ');
  });

  it('say so in a line, and stop nothing, when it can’t be made', () => {
    fs.writeFileSync(path.join(repo, 'broken'), '');
    expect(said(git('checkout', 'later'))).toBe(
      "The door's Swift was NOT made. To see why: node scripts/door-swift.mjs",
    );
  });
});
