// What shared/data-categories.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _getAssessmentCategoryId: typeof import('../../../shared/data-categories.ts')._getAssessmentCategoryId;
declare var getAssessmentCategoryId: typeof import('../../../shared/data-categories.ts').getAssessmentCategoryId;
declare var showsCategoryBadge: typeof import('../../../shared/data-categories.ts').showsCategoryBadge;
declare var getAssessmentCategoryName: typeof import('../../../shared/data-categories.ts').getAssessmentCategoryName;
declare var categoryRequired: typeof import('../../../shared/data-categories.ts').categoryRequired;
declare var assessmentNeedsCategory: typeof import('../../../shared/data-categories.ts').assessmentNeedsCategory;
declare var _categorySaveQueue: typeof import('../../../shared/data-categories.ts')._categorySaveQueue;
declare var getCategories: typeof import('../../../shared/data-categories.ts').getCategories;
declare var saveCategories: typeof import('../../../shared/data-categories.ts').saveCategories;
declare var categoryCalcMode: typeof import('../../../shared/data-categories.ts').categoryCalcMode;
declare var adoptCategoriesFromServer: typeof import('../../../shared/data-categories.ts').adoptCategoriesFromServer;
declare var _categoryListsMatch: typeof import('../../../shared/data-categories.ts')._categoryListsMatch;
declare var _setCategoriesVersion: typeof import('../../../shared/data-categories.ts')._setCategoriesVersion;
declare var _categoriesVersionLoaded: typeof import('../../../shared/data-categories.ts')._categoriesVersionLoaded;
declare var _guardCategorySave: typeof import('../../../shared/data-categories.ts')._guardCategorySave;
declare var getCategoryDraft: typeof import('../../../shared/data-categories.ts').getCategoryDraft;
declare var saveCategoryDraft: typeof import('../../../shared/data-categories.ts').saveCategoryDraft;
declare var getCategoryById: typeof import('../../../shared/data-categories.ts').getCategoryById;
