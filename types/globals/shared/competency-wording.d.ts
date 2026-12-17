// What shared/competency-wording.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var CompetencyWording: typeof import('../../../shared/competency-wording.ts').CompetencyWording;
