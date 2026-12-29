/** Tests of the old computer app (teacher/), from tests/report-note.test.js. They go with it. */

import './setup.js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { assignAll, assignBetween } from './helpers/assign-sources.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('the grader card’s hint', () => {
  const css = readFileSync(resolve(root, 'teacher/assignments.css'), 'utf-8');
  it('turns orange when the note does not start with a past-tense verb, saving the note anyway', () => {
    const preview = assignBetween('function _reportNotePreview(', 'function _saveReportNote(');
    expect(preview).toContain('CommentLint.startsPastTense(typed)');
    expect(preview).toContain("preview.classList.toggle('warn', off)");
    expect(preview).toContain("hint.className = 'grader-report-note-hint'");
    expect(css).toContain('.grader-report-note-preview.warn .grader-report-note-hint');
    expect(css).toMatch(
      /\.grader-report-note-preview\.warn \.grader-report-note-hint \{\n  color: var\(--score-2-text\);/,
    );
    const save = assignBetween('function _saveReportNote(', 'function _graderGrade(');
    // Through Grader.setReportNote since S1-T3; tests/grader.test.js holds
    // that it calls saveScoreReportNote with the same arguments.
    expect(save).toContain('Grader.setReportNote(cid, sid, aid, input.value)');
    expect(save).not.toContain('startsPastTense');
  });
});

describe('the grader card', () => {
  const src = assignAll();
  const css = readFileSync(resolve(root, 'teacher/assignments.css'), 'utf-8');

  it('sits under the grading, one quiet line until opened (Colin, Nov 13)', () => {
    const at = src.indexOf('<div class="grader-body"></div>');
    const card = src.indexOf('<details class="grader-report-note">');
    expect(at).toBeGreaterThan(0);
    expect(card).toBeGreaterThan(at);
    expect(src).toContain('Note for the Report</h2>');
    expect(src).toContain('<span class="grader-report-note-opt">Optional</span></summary>');
    expect(src).toContain(
      'If this is the student\\u2019s best piece, their report comment names it. Write what they did well and the comment adds it.',
    );
    expect(src).toContain('placeholder="e.g. used evidence from two sources to explain the causes"');
    // Open where a note is written; closed for the next student otherwise.
    expect(src).toContain("card.open = !!String(input.value || '').trim();");
    expect(src).toContain('aria-label="Note for the report"');
    expect(src).toContain("'The comment will read: \\u201C'");
    expect(src).toContain(
      'Your note isn\\u2019t used yet: start it with what the student did, like \\u201Cused \\u2026\\u201D or \\u201Cexplained \\u2026\\u201D.',
    );
  });

  it('saves on change and on Enter, and previews on every key', () => {
    const open = assignBetween('function openGrader(', 'function _graderKeydown(');
    expect(open).toMatch(/_reportNotePreview\((\/\*\* @type \{\w+\} \*\/ \()?e\.target( as \w+)?\)?\)/);
    expect(open).toMatch(/_saveReportNote\((\/\*\* @type \{\w+\} \*\/ \()?e\.target( as \w+)?\)?\)/);
    expect(open).toContain("e.key !== 'Enter'");
  });

  it('explains itself on hover, and waits for a score', () => {
    expect(src).toContain('input.title = scored ? _REPORT_NOTE_TITLE : _REPORT_NOTE_LOCKED_TITLE');
    expect(css).toContain('.grader-report-note[hidden]');
  });
});
