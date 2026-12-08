// What shared/seed-data.js sets for other files to use, as the type check sees it.
// The sample class's bulletins (shared/seed-data.js, loaded in Demo Mode only).
declare function seedDemoBulletins(): boolean;
// seed-data.js (loaded in Demo Mode only): the sample class and its seeder.
declare var DEFAULT_COURSES: Record<string, unknown>;
declare function seedIfNeeded(): void;
declare function seedDemoDrafts(): boolean;
declare function seedDemoAfterStudentPage(): void;
declare function seedDemoQuizReturned(): void;
// Set on window by shared/seed-data.js; read by name in files not type-checked yet.
declare var LEARNING_MAP: any;
