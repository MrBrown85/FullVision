// What shared/sign-in.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var resetPasswordRedirect: typeof import('../../../shared/sign-in.ts').resetPasswordRedirect;
declare var getPortal: typeof import('../../../shared/sign-in.ts').getPortal;
declare var startDemoMode: typeof import('../../../shared/sign-in.ts').startDemoMode;
declare var showRestoreAccountPrompt: typeof import('../../../shared/sign-in.ts').showRestoreAccountPrompt;
declare var ensureDisplayName: typeof import('../../../shared/sign-in.ts').ensureDisplayName;
declare var ACCOUNT_OPEN_FAILED: typeof import('../../../shared/sign-in.ts').ACCOUNT_OPEN_FAILED;
declare var promptRestoreAccount: typeof import('../../../shared/sign-in.ts').promptRestoreAccount;
declare var signUpOutcome: typeof import('../../../shared/sign-in.ts').signUpOutcome;
declare var isEmailNotConfirmed: typeof import('../../../shared/sign-in.ts').isEmailNotConfirmed;
declare var startCheckInbox: typeof import('../../../shared/sign-in.ts').startCheckInbox;
