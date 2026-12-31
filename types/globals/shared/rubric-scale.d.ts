declare var RubricScale: typeof import('../../../shared/rubric-scale.ts').RubricScale;
/** What `RubricScale.toStored` gives for a column that exists: the level and modifier to store. */
type RsStored = NonNullable<ReturnType<typeof import('../../../shared/rubric-scale.ts').RubricScale.toStored>>;
