// What shared/sentry-init.js sets for other files to use, as the type check sees it.
interface Window {
  // Second batch of data files: what window.X = ... sets and what other
  // files define. Only the members the checked data files use are typed.
  // The Sentry browser SDK (shared/sentry-init.js loads it).
  Sentry?: { captureMessage?(message: string, level?: string): unknown; captureException?(error: unknown): unknown };
}
// Set on window by shared/sentry-init.js; read by name in files not type-checked yet.
declare var sentryOnLoad: any;
declare var Sentry: any;
