/** What tests/scores-memory-guard.test.js holds every change to the scores in memory to: the places that may make one, with
    how memory and storage agree again, and what is wrong with a set of files against such a list. */
import { readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findScoreMutations, namedFunctionAround, calleeName, each } from './scores-mutations.js';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The code files of these folders, as repo paths. */
export const codeIn = dirs =>
  dirs
    .flatMap(dir =>
      readdirSync(resolve(ROOT, dir))
        .filter(name => /\.(js|ts)$/.test(name) && !name.endsWith('.d.ts')) // a declaration file holds no code
        .map(name => dir + '/' + name),
    )
    .sort();

/* Every place that changes a class's scores in memory in place, by file
   and function, with why and how memory and storage agree again. */
export const ALLOWED = {
  'shared/data-write-scores.ts: _upsertScoreOne': {
    how: 'saves',
    why: 'a level, + or −: the one-cell writer; saves the list with _saveCopy, which raises _scoresApart if it fails',
  },
  'shared/data-write-scores.ts: _keepScores': {
    how: 'callers',
    why: 'the one-cell writers here and in data-report-notes.ts, which save the list with _saveCopy after it',
  },
  'shared/data-report-notes.ts: _saveRubricCriterionNote': {
    how: 'saves',
    why: "a criterion's comment or Went Beyond: one-cell writer, saved with _saveCopy",
  },
  'shared/data-report-notes.ts: _saveTagCommentOne': {
    how: 'saves',
    why: "a competency's comment: one-cell writer, saved with _saveCopy",
  },
  'shared/data-report-notes.ts: _saveScoreCommentOne': {
    how: 'saves',
    why: 'the Overall Comment: one-cell writer, saved with _saveCopy',
  },
  'shared/data-report-notes.ts: saveScoreReportNote': {
    how: 'saves',
    why: 'the Note for the Report, saved with _saveCopy',
  },
  'shared/data-scoring.ts: _setPointsScoreOne': { how: 'saves', why: 'points: the list is saved with saveScores' },
  'shared/data-pending-ids.ts: _applyIdRekeysToScores': {
    how: 'callers',
    why: "local ids swapped for the server's; only saveScores runs it, after raising _scoresApart",
  },
  'shared/score-own-total.ts: _ownTotalPass': {
    how: 'callers',
    why: "a points score's own total (2026120502); _setPointsScoreOne saves the list after it",
  },
  'shared/data-report-notes.ts: clearScoreEntries': {
    how: 'callers',
    why: 'Clear Score; Grader.clearScore saves the list after it',
  },
  'shared/data-shape-upgrades.ts: _migrateRubricScoreKeys': {
    how: 'apart',
    why: 'old rubric keys moved under their criteria; nothing is saved, so it raises _scoresApart',
  },
  'shared/data-group-rows.ts: _replaceGroupEntries': {
    how: 'apart',
    why: "a group member's copy of the group grade; raises _scoresApart, the save comes later",
  },
  'shared/data-group-rows-set.ts: _copyGroupRowTo': {
    how: 'saves',
    why: "one row of the group's mark onto a member (a row back to The Group, a member back on a row); saveScores",
  },
  'shared/data-local-copies.ts: _loadCourseFromLS': {
    how: 'load',
    why: 'a class read from storage: memory is the saved copy, kept',
  },
  'shared/data-assessments.ts: dropScores': {
    how: 'callers',
    why: "deleted work's scores dropped; _cleanOrphanedScores saves the list after",
  },
  'shared/seed-data.js: seedIfNeeded': {
    how: 'saves',
    why: "Demo Mode's notes on the sample class, saved with saveScores",
  },
  'shared/cell-copy.ts: putCellBack': {
    how: 'saves',
    why: "the new Gradebook's undo of a typed score: Grader.undoCell saves the list",
  },
};

function guard(files) {
  const { found, isLive, called, programs, classIdMisuse } = findScoreMutations(ROOT, files);
  const fns = [];
  programs.forEach(({ ast }) => each(ast, n => /Function/.test(n.type) && fns.push(n)));

  // A direct whole-list save: _saveCopy('scores', …), through the copies' doorway (shared/class-copies.ts).
  const scoresPart = a => !!a && a.type === 'Literal' && a.value === 'scores';
  const directSave = n =>
    n.type === 'CallExpression' &&
    ((calleeName(n.callee) === '_saveCopy' && scoresPart(n.arguments[0])) ||
      ['saveScores', '_saveCourseField'].includes(n.callee.type === 'Identifier' ? n.callee.name : null));
  // The functions that save the list, and those that call one (Grader.undoCell), to a fixed point.
  const saving = new Set();
  for (let more = true; more;) {
    more = false;
    fns.forEach(fn => {
      if (saving.has(fn)) return;
      let saves = false;
      each(fn.body, n => {
        if (saves || n.type !== 'CallExpression') return;
        if (directSave(n) || called(n.callee).some(f => saving.has(f))) saves = true;
      });
      if (saves) {
        saving.add(fn);
        more = true;
      }
    });
  }
  const isSave = n => n.type === 'CallExpression' && (directSave(n) || called(n.callee).some(f => saving.has(f)));
  const savesAfter = (fn, at) => {
    let ok = false;
    each(fn.body, n => {
      if (!ok && n.start >= at && isSave(n)) ok = true;
    });
    return ok;
  };
  const raisesApart = fn => {
    let ok = false;
    each(fn.body, n => {
      if (
        n.type === 'AssignmentExpression' &&
        n.left.type === 'MemberExpression' &&
        n.left.object.name === '_scoresApart' &&
        n.right.type === 'Literal' &&
        n.right.value === true
      )
        ok = true;
    });
    return ok;
  };

  const sites = {};
  found.forEach(f => {
    const key = f.file + ': ' + f.fn;
    (sites[key] = sites[key] || { fn: namedFunctionAround(f.node), changes: [] }).changes.push(f);
  });

  // Why a listed place fails its check, or null.
  function fails(key, how) {
    const site = sites[key];
    const fn = site.fn;
    if (how === 'saves') {
      const unsaved = site.changes.filter(c => !savesAfter(fn, c.node.end));
      return unsaved.length
        ? 'no whole-list save after the change at line ' + unsaved.map(c => c.line).join(', ')
        : null;
    }
    if (how === 'apart') return raisesApart(fn) ? null : 'it no longer raises _scoresApart';
    if (how === 'load') {
      const bad = site.changes.filter(c => {
        const r = c.node.right;
        return !(
          r &&
          r.type === 'CallExpression' &&
          calleeName(r.callee) === '_readCopy' &&
          scoresPart(r.arguments[0]) &&
          r.arguments[3] &&
          r.arguments[3].value === true
        );
      });
      return bad.length ? 'line ' + bad.map(c => c.line).join(', ') + ' is not a kept read of the saved copy' : null;
    }
    if (how === 'callers') {
      const bad = [];
      let calls = 0;
      programs.forEach(({ file, ast }) =>
        each(ast, n => {
          if (n.type !== 'CallExpression' || !called(n.callee).includes(fn) || !n.arguments.some(isLive)) return;
          calls++;
          const caller = namedFunctionAround(n);
          if (!caller || !(raisesApart(caller) || savesAfter(caller, n.end))) bad.push(file + ':' + n.loc.start.line);
        }),
      );
      if (!calls) return 'nothing calls it with the scores in memory: list it as saves or apart, or take it off';
      return bad.length ? 'a call with the scores in memory is not followed by a save: ' + bad.join(', ') : null;
    }
    return 'unknown how: ' + how;
  }
  return { sites, fails, classIdMisuse };
}

/* What is wrong with `files` against `allowed`: places not listed, listed
   places gone, and listed places that fail their check. */
export function problems(files, allowed) {
  const { sites, fails, classIdMisuse } = guard(files);
  const extra = Object.keys(sites)
    .filter(key => !allowed[key])
    .map(key => 'not listed: ' + key + ' (line ' + sites[key].changes.map(c => c.line + ' ' + c.what).join(', ') + ')');
  const stale = Object.keys(allowed)
    .filter(key => !sites[key])
    .map(key => 'listed but no longer changes the scores in memory, take it off: ' + key);
  const bad = Object.keys(allowed)
    .filter(key => sites[key])
    .map(key => {
      const { how, why } = allowed[key];
      if (!why || !String(why).trim()) return key + ': no reason given';
      const wrong = fails(key, how);
      return wrong ? key + ' (' + how + '): ' + wrong : null;
    })
    .filter(Boolean);
  return { sites, extra, stale, bad, classIdMisuse };
}
