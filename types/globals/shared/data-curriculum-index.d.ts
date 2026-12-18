// What shared/data-curriculum-index.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var CURRICULUM_INDEX: typeof import('../../../shared/data-curriculum-index.ts').CURRICULUM_INDEX;
declare var loadCurriculumIndex: typeof import('../../../shared/data-curriculum-index.ts').loadCurriculumIndex;
declare var getCoursesByGrade: typeof import('../../../shared/data-curriculum-index.ts').getCoursesByGrade;
declare var getSubjectsByGrade: typeof import('../../../shared/data-curriculum-index.ts').getSubjectsByGrade;
declare var buildLearningMapFromTags: typeof import('../../../shared/data-curriculum-index.ts').buildLearningMapFromTags;
declare var curriculumCompKey: typeof import('../../../shared/data-curriculum-index.ts').curriculumCompKey;
declare var curriculumGradingDefaults: typeof import('../../../shared/data-curriculum-index.ts').curriculumGradingDefaults;
