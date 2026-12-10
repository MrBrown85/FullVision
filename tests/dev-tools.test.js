import { describe, it, expect } from 'vitest';

describe('hotspots scoring', () => {
  it('ranks by churn x lines, drops untouched files and honours top', async () => {
    const { rank } = await import('../scripts/hotspots.mjs');
    const rows = [
      { file: 'a.js', churn: 10, lines: 100 },
      { file: 'b.js', churn: 2, lines: 1000 },
      { file: 'c.js', churn: 0, lines: 9000 },
      { file: 'd.js', churn: 5, lines: 300 },
    ];
    const out = rank(rows, 2);
    expect(out.map(r => [r.file, r.score])).toEqual([
      ['b.js', 2000],
      ['d.js', 1500],
    ]);
    expect(rank(rows).map(r => r.file)).toEqual(['b.js', 'd.js', 'a.js']);
  });

  it('counts a file once per commit and reads tsc errors per file', async () => {
    const { churnFromLog, strictByFile } = await import('../scripts/hotspots.mjs');
    const churn = churnFromLog('a.js\nb.js\n\na.js\n\na.js\nc.js\n');
    expect(churn.get('a.js')).toBe(3);
    expect(churn.get('b.js')).toBe(1);
    const m = strictByFile('x/y.js(3,4): error TS2322: bad\nx/y.js(9,1): error TS7006: worse\nother line\n');
    expect(m.get('x/y.js')).toBe(2);
  });
});

describe('tidy-local decisions', () => {
  const ok = {
    protectedReason: null,
    merged: true,
    clean: true,
    locked: false,
    inUse: false,
    reflogAgeMs: 3 * 3600 * 1000,
    openPr: false,
  };

  it('parses git worktree list --porcelain', async () => {
    const { parseWorktrees } = await import('../scripts/tidy-local.mjs');
    const text = [
      'worktree /r',
      'HEAD aaa',
      'branch refs/heads/main',
      '',
      'worktree /r/.claude/worktrees/agent-1',
      'HEAD bbb',
      'detached',
      'locked reason here',
      '',
    ].join('\n');
    const [a, b] = parseWorktrees(text);
    expect(a).toMatchObject({ path: '/r', head: 'aaa', branch: 'main', locked: false });
    expect(b).toMatchObject({ path: '/r/.claude/worktrees/agent-1', detached: true, locked: true, branch: null });
  });

  it('never touches the main worktree or a desktop-session worktree', async () => {
    const { protectedReason } = await import('../scripts/tidy-local.mjs');
    expect(protectedReason('/r', '/r')).toBe('main worktree');
    expect(protectedReason('/r/.claude/worktrees/happy-name', '/r')).toMatch(/desktop/);
    expect(protectedReason('/r/.claude/worktrees/agent-ab12', '/r')).toBeNull();
    expect(protectedReason('/elsewhere/wt', '/r')).toBeNull();
  });

  it('removes a worktree only when every condition holds', async () => {
    const { keepReason } = await import('../scripts/tidy-local.mjs');
    expect(keepReason(ok)).toBeNull();
    expect(keepReason({ ...ok, merged: false })).toBe('not merged');
    expect(keepReason({ ...ok, clean: false })).toBe('uncommitted changes');
    expect(keepReason({ ...ok, locked: true })).toBe('locked');
    expect(keepReason({ ...ok, inUse: true })).toMatch(/process/);
    expect(keepReason({ ...ok, reflogAgeMs: 60 * 1000 })).toMatch(/2 hours/);
    expect(keepReason({ ...ok, openPr: true })).toBe('open PR');
    expect(keepReason({ ...ok, protectedReason: 'main worktree' })).toBe('main worktree');
  });

  it('keeps main, production, checked-out, open-PR and unmerged branches', async () => {
    const { branchKeepReason } = await import('../scripts/tidy-local.mjs');
    const b = { name: 'x', checkedOut: false, merged: true, openPr: false };
    expect(branchKeepReason(b)).toBeNull();
    expect(branchKeepReason({ ...b, name: 'main' })).toBe('protected branch');
    expect(branchKeepReason({ ...b, name: 'production' })).toBe('protected branch');
    expect(branchKeepReason({ ...b, checkedOut: true })).toBe('checked out');
    expect(branchKeepReason({ ...b, openPr: true })).toBe('open PR');
    expect(branchKeepReason({ ...b, merged: false })).toBe('not merged');
  });

  it('treats a PR head that equals or contains the tip as merged', async () => {
    const { coveredByPr } = await import('../scripts/tidy-local.mjs');
    const anc = (a, b) => a === 'tip' && b === 'later';
    expect(coveredByPr('tip', ['tip'], anc)).toBe(true);
    expect(coveredByPr('tip', ['other', 'later'], anc)).toBe(true);
    expect(coveredByPr('tip', ['other'], anc)).toBe(false);
  });
});
