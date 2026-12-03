// What shared/supabase.js sets for other files to use, as the type check sees it.
// Set by shared/supabase.js (window.getSupabase): the client, or null.
declare function getSupabase(): FvSupabase | null;
// shared/supabase.js sets these on window; the data files call them by name.
declare function refreshSupabaseSession(): Promise<{ session?: { access_token?: string } | null }>;
declare function showSessionExpiredToast(): void;
declare function isDemoMode(): boolean;
declare function signOut(opts?: {
  force?: boolean;
  redirect?: string;
}): Promise<{ unsent?: number } | null | undefined>;
// Set on window by shared/supabase.js; read by name in files not type-checked yet.
declare var __fvClientId: any;
declare var _supabase: any;
declare var getCurrentUser: any;
declare var isSigningOut: any;
declare var onAuthChange: any;
declare var requireAuth: any;
declare var resendSignUpEmail: any;
declare var signIn: any;
declare var signInWithGoogle: any;
declare var signUp: any;
