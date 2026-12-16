// What shared/sign-in.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var resetPasswordRedirect: typeof import('../../../shared/sign-in.js').resetPasswordRedirect;
declare var getPortal: typeof import('../../../shared/sign-in.js').getPortal;
declare var startDemoMode: typeof import('../../../shared/sign-in.js').startDemoMode;
declare var showRestoreAccountPrompt: typeof import('../../../shared/sign-in.js').showRestoreAccountPrompt;
declare var ensureDisplayName: typeof import('../../../shared/sign-in.js').ensureDisplayName;
declare var ACCOUNT_OPEN_FAILED: typeof import('../../../shared/sign-in.js').ACCOUNT_OPEN_FAILED;
declare var promptRestoreAccount: typeof import('../../../shared/sign-in.js').promptRestoreAccount;
declare var signUpOutcome: typeof import('../../../shared/sign-in.js').signUpOutcome;
declare var isEmailNotConfirmed: typeof import('../../../shared/sign-in.js').isEmailNotConfirmed;
declare var startCheckInbox: typeof import('../../../shared/sign-in.js').startCheckInbox;
