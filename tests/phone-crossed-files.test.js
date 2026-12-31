/**
 * The phone app's files that have moved to the new data layer (teacher-mobile/redraw.ts says how). Each reaches students,
 * marks and saves only through data-api/, whose twin door/ answers on the new database, so what one of these files asked
 * of today's layer itself would come from the wrong database. Every file of the phone app is in CROSSED.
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
  'teacher-mobile/observe-pills.ts': [],
  'teacher-mobile/private-words.ts': [],
  'teacher-mobile/concerns-sheet.ts': [],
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
  'teacher-mobile/add-work-kept.ts': [],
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
  'teacher-mobile/grade-shared.ts': [],
  'teacher-mobile/grade-kept.ts': [],
  'teacher-mobile/grade-link.ts': [],
  'teacher-mobile/grade-photos.ts': ['MarkupPaint'], // marks laid over a picture on the page: no data
  'teacher-mobile/grade-quiz.ts': [],
  'teacher-mobile/grade-work.ts': [],
  'teacher-mobile/grade-work-card.ts': [],
  'teacher-mobile/grade-work-in.ts': [],
  'teacher-mobile/grade-work-tabs.ts': [],
  'teacher-mobile/grade-swiper.ts': [],
  'teacher-mobile/grade-take-back.ts': [],
  'teacher-mobile/grade-units.ts': [],
  'teacher-mobile/grade-writing.ts': [],
  'teacher-mobile/grade-writing-comments.ts': [],
  'teacher-mobile/level-sheet.ts': [],
  'teacher-mobile/markup.ts': [],
  // How a mark is drawn, found under a finger, and settled on a line of writing: no data.
  'teacher-mobile/markup-fingers.ts': ['MarkupDraw', 'MarkupSnap'],
  'teacher-mobile/markup-icons.ts': [],
  'teacher-mobile/markup-marks.ts': ['MarkupDraw'],
  'teacher-mobile/markup-state.ts': [],
  'teacher-mobile/markup-view.ts': ['MarkupDraw'],
  'teacher-mobile/revision-sheet.ts': [],
  'teacher-mobile/tab-grade.ts': [],
  'teacher-mobile/not-open.ts': [],
  'teacher-mobile/pin-page.ts': [],
  'teacher-mobile/pull-refresh.ts': [],
  'teacher-mobile/screen-keep.ts': [],
  'teacher-mobile/tab-bar.ts': [],
  'teacher-mobile/tab-room.ts': [],
  'teacher-mobile/tab-slide.ts': [],
  'teacher-mobile/work-wall.ts': [],
  'teacher-mobile/work-wall-view.ts': [],
};

/** Files with no data in them, which any file may use: words, markup, switches, a recording's arithmetic, and how a post,
    writing, a sound and a split scan are drawn. */
const NO_DATA = [
  ...[
    'html',
    'constants',
    'build-flags',
    'app-level',
    'points-typed',
    'recording-model',
    'audio-wave',
    'writing-html',
    'writing-model',
  ].map(name => `shared/${name}.ts`),
  'shared/bulletin-reactions.ts',
  's/bulletins-tabs.ts',
  's/bulletins-view.ts',
  'shared/add-work-split-model.ts',
  'shared/add-work-stage.ts',
  'shared/writing-marks.ts',
];
const read = rel => readAppFile(rel, codeOf(rel, fs.readFileSync(rel, 'utf8')));
const importsOf = (rel, { ast }) =>
  ast.body
    .filter(({ type }) => type === 'ImportDeclaration')
    .map(({ source, specifiers }) => ({
      from: resolveImport(source.value, rel),
      names: specifiers.map(({ imported, local }) => imported?.name ?? local.name),
    }));

/** The rest of today's code that the phone's page still loads. */
const LOADED = importsOf('teacher-mobile/entry.js', read('teacher-mobile/entry.js'))
  .map(({ from }) => from)
  .filter(rel => /^(shared|teacher|s)\/.*\.ts$/.test(rel));

const layer = importsOf('data-api/layer.ts', read('data-api/layer.ts')).map(({ from }) => from);
const files = new Set([...layer, ...LOADED].filter(rel => !NO_DATA.includes(rel)));
const names = new Set([...files].flatMap(rel => (info => [...info.offers, ...bridgeOf(info)])(read(rel))));

/** What a file asks of today's layer: a name it takes from the page, or imports. */
function asks(rel) {
  const info = read(rel);
  const imported = importsOf(rel, info).filter(
    ({ from }) => /^(shared|teacher|s)\//.test(from) && !NO_DATA.includes(from),
  );
  return [...new Set([...info.reads].filter(name => names.has(name)).concat(imported.flatMap(each => each.names)))];
}

describe('a phone file on the new data layer', () => {
  it('every one is listed here', () => {
    const all = fs.readdirSync('teacher-mobile').filter(name => name.endsWith('.ts'));
    expect(all.map(name => `teacher-mobile/${name}`).filter(rel => !(rel in CROSSED))).toEqual([]);
  });
  it.each(Object.entries(CROSSED))('%s asks nothing else of today’s', (rel, still) => {
    expect(names.has('getStudents') && names.has('COURSES') && names.has('GB')).toBe(true);
    expect(asks(rel).sort()).toEqual([...still].sort());
  });
});
