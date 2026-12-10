// What shared/rubric-scale.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var RubricScale: typeof import('../../../shared/rubric-scale.js').RubricScale;
/** What `RubricScale.toStored` gives for a column that exists: the level and modifier to store. */
type RsStored = NonNullable<ReturnType<typeof import('../../../shared/rubric-scale.js').RubricScale.toStored>>;
