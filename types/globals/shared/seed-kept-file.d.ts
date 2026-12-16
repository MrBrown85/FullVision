// What shared/seed-kept-file.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var seedDemoKeptFile: typeof import('../../../shared/seed-kept-file.js').seedDemoKeptFile;
declare var KeptFileDemo: typeof import('../../../shared/seed-kept-file.js').KeptFileDemo;
