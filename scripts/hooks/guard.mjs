// scripts/hooks/guard.mjs: Claude Code's PreToolUse hook for FullVision's hard limits.
//
// CLAUDE.md states the rules; this makes the ones a session could break by
// accident impossible to break by accident (docs/testing.md, "Hooks"):
//
//   1. Nothing goes into `production` unless Colin's latest message says
//      "release" (CLAUDE.md rule 8).
//   2. A change to the live database (gradebook-prod) asks him first:
//      every apply_migration and deploy_edge_function, and any execute_sql
//      that is not plainly a read (CLAUDE.md rule 1).
//   3. No skipped git hooks, and no force-push to main or production.
//
// The git hooks (.githooks/) hold the rest, for everyone who commits.
//
// Claude Code pipes the tool call in as JSON on stdin. The answer is JSON on
// stdout (permissionDecision deny or ask), or nothing to let the call go
// ahead. Any error in here lets the call go ahead: a broken guard must never
// stop all work, and CI and the reviewer still stand behind it.

import { execFileSync } from 'node:child_process';
import { closeSync, fstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const LIVE_PROJECT = 'novsfeqjhbleyyaztmlh';

// --- reading the input -------------------------------------------------------

/** A line of the log that is not all there: still being written, or cut short. */
class HalfWritten extends Error {}

// What the app writes by itself. Any other block (a pasted text, an artifact, a skill's name) is part of a message.
const APP_EVENT =
  /^\s*<(system-reminder|task-notification|ci-monitor-event|agent-message|cross-session-message|command-name|local-command-[a-z]+)\b/;

/** The text without the app's blocks, each to the last such end, as its text may hold one. An end may repeat its id. */
const outside = text => text.replace(/<([a-z][\w-]*)\b[^>]*>[\s\S]*<\/\1\b[^>]*>/gi, ' ').trim();

/** The words outside the app's blocks, or '' when half of one is left over: then whose words are they? */
const wordsOutside = text => (/<\/?[a-z][\w-]*[^>]*>/i.test(outside(text)) ? '' : outside(text));

const isAppEvent = text => APP_EVENT.test(text) && !outside(text);

/**
 * Colin's words in one row of the log, going by the row's own marks. undefined: not a message of his. '': it is, or
 * may be, but there are no words that are surely his.
 */
function typedText(row) {
  const sent = row.type === 'attachment' ? row.attachment : row;
  if (row.type !== 'user' && sent?.type !== 'queued_command') return undefined;
  if (row.isMeta || sent.isMeta || row.isSidechain || row.isCompactSummary) return undefined;
  const content = sent === row ? row.message?.content : sent.prompt;
  const parts = Array.isArray(content) ? content : [{ type: 'text', text: String(content ?? '') }];
  if (parts.some(part => part.type === 'tool_result')) return undefined;

  const notTyped = sent.hostSaysNotTyped || sent.mayNotBeTyped || sent.textNotTyped;
  // Rows from before the marks have no writer, and neither do some of the app's.
  const writer = sent.origin?.kind ?? sent.turnOrigin;
  if (writer !== 'human') {
    if (notTyped || (writer && writer !== 'sdk')) return undefined;
    if (parts.every(part => part.type === 'text' && isAppEvent(part.text))) return undefined;
    // Sent through the app's door, or mid-work with no writer: someone's message, and not surely his.
    if (writer || sent !== row) return '';
  }
  if (notTyped) return '';
  const texts = parts.filter(part => part.type === 'text').map(part => wordsOutside(part.text));
  return texts.filter(Boolean).join('\n');
}

/** Does a message that may be his still wait in the queue? Its rows do not say who wrote it. `rows`: newest first. */
function waiting(rows) {
  const queue = [];
  const isEvent = content => isAppEvent(String(content ?? ''));
  for (const { operation, content } of rows.toReversed()) {
    if (operation === 'enqueue') queue.push(content);
    // This row does not say what it took, and it is not always the oldest: take it to be the app's while one is there.
    else if (operation === 'dequeue') queue.splice(Math.max(0, queue.findIndex(isEvent)), 1);
    else if (queue.includes(content)) queue.splice(queue.indexOf(content), 1);
  }
  return !queue.every(isEvent);
}

/** His latest message in these whole lines, or undefined. `queued` gathers the queue's rows passed on the way back. */
function readBack(text, queued) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    let row;
    try {
      row = JSON.parse(lines[i]);
    } catch {
      // It may be his.
      if (/^\{("|$)/.test(lines[i])) throw new HalfWritten();
      continue;
    }
    if (row?.type === 'queue-operation') queued.push(row);
    const words = row ? typedText(row) : undefined;
    if (words !== undefined) return waiting(queued) ? '' : words;
  }
  return undefined;
}

/** Colin's latest message in the session transcript, or '' when there is none or it can't be told what he said. */
export function lastUserText(transcriptText) {
  return readBack(String(transcriptText || ''), []) ?? '';
}

/**
 * The same, from the log's file, read from its end a piece at a time: a long chat's log is too big to open whole.
 * Throws when the file, or a line of it that may be his, can't be read.
 */
export function lastUserTextIn(file, size = 1 << 20) {
  const fd = openSync(file, 'r');
  try {
    const queued = [];
    // The end of a line that begins in a piece not read yet.
    let rest = [];
    for (let end = fstatSync(fd).size; end > 0;) {
      const start = Math.max(0, end - size);
      const piece = Buffer.alloc(end - start);
      if (readSync(fd, piece, 0, piece.length, start) !== piece.length) throw new Error('The log was cut short.');
      end = start;
      // Cut at a line's end, never inside a letter.
      const cut = start === 0 ? 0 : piece.indexOf(10) + 1;
      if (start > 0 && cut === 0) {
        rest.unshift(piece);
        continue;
      }
      const text = readBack(Buffer.concat([piece.subarray(cut), ...rest]).toString('utf-8'), queued);
      if (text !== undefined) return text;
      rest = [piece.subarray(0, cut)];
    }
    return '';
  } finally {
    closeSync(fd);
  }
}

/**
 * Split a shell command into its simple commands (on && || ; | and newlines), each as it would be without what may
 * stand before its verb: FOO=1, and git's own options (git -C folder push).
 */
export function simpleCommands(command) {
  return String(command || '')
    .split(/&&|\|\||;|\||\n/)
    .map(part =>
      part
        .trim()
        .replace(/^(\w+=\S*\s+)+/, '')
        .replace(/^git(\s+(-[Cc]\s+\S+|--[\w-]+(=\S+)?))+/, 'git'),
    )
    .filter(Boolean);
}

/** The command's words after its first `skip`, without quotes. */
const words = (cmd, skip) => cmd.replace(/["']/g, '').split(/\s+/).slice(skip);

// --- rule 1: production -------------------------------------------------------

/** Does this command put something into production? 'pr-merge:N' when it needs a lookup. */
export function productionTouch(command) {
  for (const cmd of simpleCommands(command)) {
    if (/^gh\s+pr\s+(create|edit)\b/.test(cmd) && /\s(--base|-B)[=\s]*["']?production\b/.test(cmd)) return 'pr-create';
    if (/^git\s+push\b/.test(cmd)) {
      const args = words(cmd, 2).filter(a => !a.startsWith('-'));
      // The refspecs after the remote: production, x:production, refs/heads/production.
      if (args.slice(1).some(ref => /(^|:|refs\/heads\/)production$/.test(ref))) return 'push';
    }
    if (/^gh\s+pr\s+merge\b/.test(cmd)) {
      const number = words(cmd, 3).map(word => word.match(/^(?:\S+\/pull\/)?(\d+)$/)?.[1]);
      return 'pr-merge:' + (number.find(Boolean) ?? '');
    }
    const apiMerge = cmd.match(/^gh\s+api\b.*pulls\/(\d+)\/merge\b/);
    if (apiMerge) return 'pr-merge:' + apiMerge[1];
  }
  return '';
}

export function saidRelease(text) {
  return /\brelease\b/i.test(text || '');
}

// --- rule 2: the live database ----------------------------------------------

/** Is this SQL plainly a read? Anything that might write is not. */
export function isPlainRead(sql) {
  const text = String(sql || '')
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .toLowerCase();
  if (!/^\s*(select|with|explain|show)\b/.test(text)) return false;
  const writes =
    /\b(insert|update|delete|merge|alter|create|drop|truncate|grant|revoke|comment\s+on|copy|call|do|vacuum|reindex|refresh|lock|set\s+(local\s+)?role|set_config|nextval|setval|pg_terminate_backend|pg_cancel_backend)\b/;
  return !writes.test(text);
}

export function liveDatabaseDecision(toolName, input) {
  if (!input || input.project_id !== LIVE_PROJECT) return null;
  if (/apply_migration$/.test(toolName)) return 'a migration on gradebook-prod';
  if (/deploy_edge_function$/.test(toolName)) return 'an edge function deploy to gradebook-prod';
  if (/execute_sql$/.test(toolName) && !isPlainRead(input.query)) return 'SQL on gradebook-prod that may write';
  return null;
}

// --- rule 3: skipped checks and force-pushes -------------------------------------

/** -n among a commit's options, alone or in a bundle (-nm), outside its message. */
const hasShortNoVerify = cmd =>
  words(cmd.replace(/"(\\.|[^"\\])*"|'[^']*'/g, 'text').replace(/["'].*$/, ''), 2).some(a => /^-[aeopqsv]*n/.test(a));

export function skippedChecks(command, currentBranch) {
  if (/\bgit\b[^\n;&|]*\bcore\.hooksPath(=|\s+(?!\.githooks\b)[^\s;&|])/i.test(command))
    return 'it turns the git hooks off';
  for (const cmd of simpleCommands(command)) {
    if (!/^git\s+(commit|push|merge|rebase)\b/.test(cmd)) continue;
    if (/\s--no-verify\b/.test(cmd) || (/^git\s+commit\b/.test(cmd) && hasShortNoVerify(cmd)))
      return 'it skips the git hooks (--no-verify)';
    if (!/^git\s+push\b/.test(cmd)) continue;
    if (!/\s(--force(-with-lease)?(=\S+)?|-[a-zA-Z]*f[a-zA-Z]*)(\s|$)/.test(cmd) && !/\s\+\S+/.test(cmd)) continue;
    const args = words(cmd, 2).filter(a => !a.startsWith('-'));
    const refs = args.slice(1).map(ref => ref.replace(/^\+/, '').split(':').pop());
    const targets = refs.length ? refs : [currentBranch()];
    if (targets.some(ref => /^(refs\/heads\/)?(main|production)$/.test(ref || ''))) {
      return 'it force-pushes to main or production';
    }
  }
  return '';
}

// --- the decision ------------------------------------------------------------------

const deny = reason => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
});
const ask = reason => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason },
});

/**
 * @param {any} event the hook's stdin JSON
 * @param {{ latest: () => string, branch: () => string, prBase: (n: string) => string }} env
 */
export function decide(event, env) {
  const tool = String(event.tool_name || '');
  const input = event.tool_input || {};

  const live = liveDatabaseDecision(tool, input);
  if (live) return ask(`This is ${live}. CLAUDE.md rule 1: Colin sees it and approves it first.`);
  if (tool !== 'Bash') return null;

  const command = String(input.command || '');
  let touch = productionTouch(command);
  if (touch.startsWith('pr-merge:')) touch = env.prBase(touch.slice(9)) === 'production' ? 'pr-merge' : '';
  if (touch && !saidRelease(env.latest())) {
    return deny(
      'This puts work into production, and Colin\'s latest message does not say "release". ' +
        'A release happens only on his word in that moment (CLAUDE.md rule 8). Tell him it is ready and wait.',
    );
  }

  const skipped = skippedChecks(command, env.branch);
  return skipped ? deny(`Not allowed: ${skipped}. Fix what the check found instead.`) : null;
}

// --- running as the hook -------------------------------------------------------------

function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
  } catch {
    return '';
  }
}

function realEnv(event) {
  const cwd = event.cwd || process.cwd();
  return {
    latest: () => {
      // Claude Code may be writing the last line now: look again, for a second.
      for (let looks = 0; looks < 10; looks++) {
        try {
          return lastUserTextIn(event.transcript_path);
        } catch (error) {
          if (!(error instanceof HalfWritten)) break;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
        }
      }
      // Can't read what he said: he has not said it.
      return '';
    },
    branch: () => git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(),
    prBase: n => {
      try {
        // No number: the PR of the branch checked out where the command runs.
        const args = n ? ['pr', 'view', n, '--repo', 'MrBrown85/FullVision'] : ['pr', 'view'];
        return execFileSync('gh', [...args, '--json', 'baseRefName', '-q', '.baseRefName'], {
          cwd,
          encoding: 'utf-8',
          stdio: ['ignore', 'pipe', 'ignore'],
          timeout: 10000,
        }).trim();
      } catch {
        // Can't tell which branch the PR goes into: treat it as production, the safe side.
        return 'production';
      }
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const event = JSON.parse(readFileSync(0, 'utf-8') || '{}');
    const answer = decide(event, realEnv(event));
    if (answer) process.stdout.write(JSON.stringify(answer));
  } catch {
    // Never block work because the guard itself failed.
  }
}
