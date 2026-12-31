// @ts-check
/* The session functions shared/supabase.ts sets on window, passed on for data-api/. That file exports nothing, because
   tests run it as a plain script. Each is looked up as it is called, so a test's stand-in client is the one that answers. */
export interface SessionUser {
  readonly id: string;
  readonly email?: string;
  readonly user_metadata?: { readonly display_name?: string };
  readonly identities?: unknown[];
}
export interface Session {
  readonly user?: SessionUser;
}
export interface SessionAnswer {
  readonly user?: SessionUser | null;
  readonly session?: Session | null;
}
/** What data-api/ asks of the Supabase client itself. */
export interface SessionClient {
  rpc(name: string, asks: object): PromiseLike<{ data: unknown; error: Error | null; status?: number }>;
  readonly storage: {
    from(bucket: string): {
      upload(name: string, data: Blob, how: { contentType: string; upsert: boolean }): Promise<{ error: Error | null }>;
      download(name: string): Promise<{ data: Blob | null; error: Error | null }>;
    };
  };
  readonly auth: {
    getSession(): Promise<{ data: { session: Session | null } }>;
    signOut(asks: { scope: 'local' }): Promise<unknown>;
    updateUser(change: { password: string }): Promise<{ error: Error | null }>;
    resetPasswordForEmail(email: string, options: { redirectTo: string }): Promise<{ error: Error | null }>;
    onAuthStateChange(hear: (event: string, session: Session | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
  };
}

// The new app says a session has ended on the sync dot alone (CLAUDE.md, rule 5). Its callers look for it first. The phone
// app keeps the toast it has.
if (!window.__MOBILE) Reflect.deleteProperty(window, 'showSessionExpiredToast');

/** Whether this device is in Demo Mode. */
export const inDemoMode = (): boolean => window.isDemoMode();

export const session = {
  client: (): SessionClient | null => getSupabase() as SessionClient | null,
  /** Who the session saved on this device is for, with no internet too (supabase-js keeps it as sb-<project>-auth-token). */
  saved(): SessionUser | null {
    try {
      const keys = Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at) ?? '');
      const key = keys.find(each => /^sb-.*-auth-token$/.test(each)) ?? '';
      const kept = JSON.parse(localStorage.getItem(key) ?? 'null');
      const user = kept?.user || kept?.currentSession?.user;
      return user?.id ? user : null;
    } catch {
      return null; // it can't be read: signed out
    }
  },
  /** Resolves once the server has checked the session. Nobody is signed in: the browser goes to the sign-in page. */
  check: (): Promise<void> => requireAuth(),
  /** Whether the server has just turned this page's sign-in down. Asked once. */
  wasTurnedAway(): boolean {
    try {
      const is = sessionStorage.getItem('fv-turned-away') === '1';
      sessionStorage.removeItem('fv-turned-away');
      return is;
    } catch {
      return false; // no storage, and so no classes here either
    }
  },
  renew: (): Promise<boolean> => renewSession(),
  signIn: (email: string, password: string): Promise<SessionAnswer> => signIn(email, password),
  signUp: (email: string, password: string, name: string): Promise<SessionAnswer> => signUp(email, password, name),
  signInWithGoogle: (): Promise<void> => signInWithGoogle(),
  resendSignUpEmail: (email: string): Promise<void> => resendSignUpEmail(email),
  signOut: (opts?: { redirect?: string }): Promise<void> => signOut(opts),
};
