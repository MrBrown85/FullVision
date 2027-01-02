/* apple-token.ts: back from Apple, hands supabase/functions/apple-sign-in what Apple gave with the sign-in. Apple wants it
   back when the account goes, so that it no longer lists FullVision for that teacher. Supabase gives it this once. */

/** Nobody waits for this or hears of it. It outlives the page, which opens FullVision meanwhile. */
export async function keepAppleToken(): Promise<void> {
  const session = (await getSupabase()?.auth.getSession())?.data.session;
  const { SUPABASE_URL, SUPABASE_KEY } = window.__ENV ?? {};
  if (!session?.access_token || !session.provider_refresh_token || !SUPABASE_URL) return;
  const address = '/functions/v1/apple-sign-in?forceFunctionRegion=ca-central-1';
  await fetch(SUPABASE_URL.replace(/\/$/, '') + address, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: SUPABASE_KEY ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: session.provider_refresh_token }),
    credentials: 'omit',
    keepalive: true,
  });
}
