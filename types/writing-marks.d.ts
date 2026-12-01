// Globals for the writing-marks slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

interface Window {
  // shared/writing-marks-rule.js: highlight, superscript and subscript in the writing's rule.
  WritingMarkRule: any;
  // shared/word-equations.js: a Word equation (OMML) as one line of text with superscripts.
  WordEquations: any;
  // s/writing-marks-edit.js: the editor's Highlight, Superscript and Subscript.
  WritingMarkEdit: any;
  // s/writing-symbols.js: the Symbols panel and the Highlight colours under the toolbar.
  WritingSymbols: any;
}
