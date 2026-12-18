// What teacher/learner-profile.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var LearnerProfile: typeof import('../../../teacher/learner-profile.ts').LearnerProfile;
