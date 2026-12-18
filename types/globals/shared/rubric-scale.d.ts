// What shared/rubric-scale.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var RubricScale: typeof import('../../../shared/rubric-scale.ts').RubricScale;
/** What `RubricScale.toStored` gives for a column that exists: the level and modifier to store. */
type RsStored = NonNullable<ReturnType<typeof import('../../../shared/rubric-scale.ts').RubricScale.toStored>>;
interface Window {
  // The level words the student page may hand over (nothing in the repo sets it today; the words are read when PROF_LABELS is not loaded).
  FV_LEVEL_WORDS?: Record<number, string>;
}
