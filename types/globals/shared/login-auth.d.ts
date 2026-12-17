// What shared/login-auth.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var maybePromptRestoreAccount: typeof import('../../../shared/login-auth.ts').maybePromptRestoreAccount;
declare var switchTab: typeof import('../../../shared/login-auth.ts').switchTab;
