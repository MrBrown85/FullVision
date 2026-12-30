// What shared/data-learning-map.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getLearningMap: typeof import('../../../shared/data-learning-map.ts').getLearningMap;
declare var saveLearningMap: typeof import('../../../shared/data-learning-map.ts').saveLearningMap;
declare var _learningMapIdRemap: typeof import('../../../shared/data-learning-map.ts')._learningMapIdRemap;
declare var _learningMapTags: typeof import('../../../shared/data-learning-map.ts')._learningMapTags;
declare var _patchLearningMapEntityId: typeof import('../../../shared/data-learning-map.ts')._patchLearningMapEntityId;
declare var getCompetencyGroupById: typeof import('../../../shared/data-learning-map.ts').getCompetencyGroupById;
declare var getGroupedSections: typeof import('../../../shared/data-learning-map.ts').getGroupedSections;
declare var getSections: typeof import('../../../shared/data-learning-map.ts').getSections;
declare var getSubjects: typeof import('../../../shared/data-learning-map.ts').getSubjects;
declare var _allTagsCache: typeof import('../../../shared/data-learning-map.ts')._allTagsCache;
declare var getAllTags: typeof import('../../../shared/data-learning-map.ts').getAllTags;
declare var getTagById: typeof import('../../../shared/data-learning-map.ts').getTagById;
declare var _tagToSectionCache: typeof import('../../../shared/data-learning-map.ts')._tagToSectionCache;
declare var getSectionForTag: typeof import('../../../shared/data-learning-map.ts').getSectionForTag;
