// Globals for the writing-marks slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

interface Window {
  // shared/writing-marks-rule.ts: highlight, superscript and subscript in the writing's rule.
  WritingMarkRule: typeof import('../shared/writing-marks-rule.ts').WritingMarkRule;
}
