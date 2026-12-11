// What shared/audio-output.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var AudioOutput: typeof import('../../../shared/audio-output.js').AudioOutput;
