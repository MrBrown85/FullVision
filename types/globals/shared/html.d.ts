// What shared/html.ts sets for other files to use through its bridge (docs/plans/es-modules-plan.md, "The Bridge",
// rule 3): the module's own types, so classic files are checked against the real functions. Deleted with the bridge.
declare var esc: typeof import('../../../shared/html.ts').esc;
