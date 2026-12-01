// What shared/supabase.js sets for other files to use, as the type check sees it.
// Set by shared/supabase.js (window.getSupabase): the client, or null.
declare function getSupabase(): FvSupabase | null;
// shared/supabase.js sets these on window; the data files call them by name.
declare function refreshSupabaseSession(): Promise<{ session?: { access_token?: string } | null }>;
declare function showSessionExpiredToast(): void;
declare function isDemoMode(): boolean;
declare function signOut(opts?: { force?: boolean; redirect?: string }): Promise<unknown>;
