/**
 * The phone app's files that have moved to the new data layer (teacher-mobile/redraw.ts says how). Each reaches students,
 * marks and saves only through data-api/, whose twin door/ answers on the new database, so what one of these files asked
 * of today's layer itself would come from the wrong database. A file joins CROSSED when it moves over.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { bridgeOf, readAppFile } from '../scripts/modules/repo.mjs';
import { resolveImport } from '../scripts/modules/import-graph.mjs';
import { codeOf } from '../scripts/source-code.mjs';

/** Each file that has moved, and what it still asks today's layer for: the ticket that takes it away, or why it stays. */
const CROSSED = {
  'teacher-mobile/redraw.ts': [],
  'teacher-mobile/sign-in.ts': ['showRestoreAccountPrompt'], // the question itself, drawn over the page: no data
  'teacher-mobile/settings-sheet.ts': [],
  'teacher-mobile/shell.ts': ['leaveDemoMode', 'leaveDemoUnsentText'], // tests/demo-mode-pill.test.js holds the shell to these names
  'teacher-mobile/observe-notes.ts': [],
  'teacher-mobile/observe-follow-ups.ts': [],
  'teacher-mobile/tab-observe.ts': [],
  'teacher-mobile/sweep.ts': [],
  'teacher-mobile/tab-bulletins.ts': [],
  'teacher-mobile/bulletins-bubbles.ts': [],
  'teacher-mobile/bulletins-edit.ts': [],
  'teacher-mobile/bulletins-model.ts': [],
  'teacher-mobile/bulletins-pin-done.ts': [],
  'teacher-mobile/bulletins-seen.ts': [],
  'teacher-mobile/bulletins-write.ts': [],
  // How a level is written and coloured, from the one grade file (shared/calc.ts).
  'teacher-mobile/components.ts': ['levelCode', 'roundLevel'],
  'teacher-mobile/card-stack.ts': [],
  'teacher-mobile/student-card.ts': [],
  'teacher-mobile/student-detail.ts': [],
  'teacher-mobile/students-list.ts': [],
  'teacher-mobile/tab-students.ts': [],
  'teacher-mobile/grade-list.ts': [],
  'teacher-mobile/grade-list-filters.ts': [],
  'teacher-mobile/grade-list-menu.ts': [],
  'teacher-mobile/grade-list-return.ts': [],
  'teacher-mobile/grade-list-rows.ts': [],
  'teacher-mobile/grade-list-sheet.ts': [],
  'teacher-mobile/team-phone.ts': [],
  'teacher-mobile/team-phone-change.ts': [],
  'teacher-mobile/add-work.ts': [],
  'teacher-mobile/add-work-view.ts': [],
  'teacher-mobile/split-scan.ts': [],
  'teacher-mobile/split-scan-check.ts': [],
  'teacher-mobile/split-scan-model.ts': [],
  'teacher-mobile/split-scan-names.ts': [],
  'teacher-mobile/split-scan-pictures.ts': [],
  'teacher-mobile/split-scan-view.ts': [],
  'teacher-mobile/crit-own.ts': [],
  'teacher-mobile/grade-audio.ts': [],
  'teacher-mobile/grade-audio-comment.ts': [],
  'teacher-mobile/grade-audio-data.ts': [],
  'teacher-mobile/grade-audio-model.ts': [],
  'teacher-mobile/grade-audio-moments.ts': [],
  'teacher-mobile/grade-audio-player.ts': [],
  'teacher-mobile/grade-audio-wave.ts': [],
  'teacher-mobile/grade-card.ts': [],
  'teacher-mobile/grade-card-criteria.ts': [],
  'teacher-mobile/grade-card-paint.ts': [],
  'teacher-mobile/grade-card-reader.ts': ['levelCode'], // how a level is written, as in components.ts
  'teacher-mobile/grade-card-rows.ts': [],
  'teacher-mobile/grade-card-typed.ts': [],
  'teacher-mobile/grade-card-writes.ts': [],
  'teacher-mobile/grade-group-moves.ts': [],
  'teacher-mobile/grade-group-rows.ts': [],
  'teacher-mobile/grade-look.ts': [],
  'teacher-mobile/grade-move.ts': [],
  'teacher-mobile/grade-paper.ts': [],
  'teacher-mobile/grade-reader.ts': [],
  'teacher-mobile/grade-reader-bar.ts': [],
  'teacher-mobile/grade-return-bar.ts': [],
  'teacher-mobile/grade-revision.ts': [],
  'teacher-mobile/grade-revision-bar.ts': [],
  'teacher-mobile/grade-rubric.ts': [],
  'teacher-mobile/grade-screen.ts': [],
  // The rows as today's layer has them, for the student's work on a card (ticket 08) and the Grade tab's list (06).
  'teacher-mobile/grade-shared.ts': ['getAssignedAssessments', 'getStudents'],
  'teacher-mobile/grade-swiper.ts': [],
  'teacher-mobile/grade-take-back.ts': [],
  'teacher-mobile/grade-units.ts': [],
  'teacher-mobile/grade-writing.ts': [],
  'teacher-mobile/grade-writing-comments.ts': [],
  'teacher-mobile/level-sheet.ts': [],
  'teacher-mobile/typed-sheet.ts': [],
  'teacher-mobile/revision-sheet.ts': [],
  'teacher-mobile/tab-grade.ts': ['GradeState'], // draftsSentence, which only tests ask for
};

/** Shared files with no data in them, which any file may use: words, markup, switches and a recording's arithmetic. */
const NO_DATA = ['html', 'constants', 'build-flags', 'app-level', 'points-typed', 'recording-model'].map(
  name => `shared/${name}.ts`,
);
/** Shared files that show today's data and that data-api/layer.ts does not start. */
const MORE = ['class-state', 'app-badge-teacher', 'grader'].map(name => `shared/${name}.ts`);

const read = rel => readAppFile(rel, codeOf(rel, fs.readFileSync(rel, 'utf8')));
const importsOf = (rel, { ast }) =>
  ast.body
    .filter(({ type }) => type === 'ImportDeclaration')
    .map(({ source, specifiers }) => ({
      from: resolveImport(source.value, rel),
      names: specifiers.map(({ imported, local }) => imported?.name ?? local.name),
    }));

const layer = importsOf('data-api/layer.ts', read('data-api/layer.ts')).map(({ from }) => from);
const files = new Set([...layer, ...MORE].filter(rel => !NO_DATA.includes(rel)));
const names = new Set([...files].flatMap(rel => (info => [...info.offers, ...bridgeOf(info)])(read(rel))));

/** What a file asks of today's layer: a name it takes from the page, or imports. */
function asks(rel) {
  const info = read(rel);
  const imported = importsOf(rel, info).filter(({ from }) => from.startsWith('shared/') && !NO_DATA.includes(from));
  return [...new Set([...info.reads].filter(name => names.has(name)).concat(imported.flatMap(each => each.names)))];
}

describe('a phone file on the new data layer', () => {
  it.each(Object.entries(CROSSED))('%s asks nothing else of today’s', (rel, still) => {
    expect(names.has('getStudents') && names.has('COURSES') && names.has('GB')).toBe(true);
    expect(asks(rel).sort()).toEqual([...still].sort());
  });
});
