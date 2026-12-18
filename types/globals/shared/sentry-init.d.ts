// What shared/sentry-init.js sets for other files to use, as the type check sees it.
interface Window {
  // Second batch of data files: what window.X = ... sets and what other
  // files define. Only the members the checked data files use are typed.
  // The Sentry browser SDK (shared/sentry-init.js loads it).
  Sentry?: {
    captureMessage?(
      message: string,
      context?: string | { level?: string; fingerprint?: string[]; [key: string]: unknown },
    ): unknown;
    captureException?(error: unknown): unknown;
    getClient?(): unknown;
  };
}
declare var Sentry: any; // any: shared/sentry-init.js sets a two-call stand-in, then calls the SDK's init() on the same name
