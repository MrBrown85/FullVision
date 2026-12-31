/* cards-request.ts: asks supabase/functions/teacher-cards for students' cards. */
import { countSend } from './app-level.ts';

const urlOf = () => {
  const base = (window.__ENV?.SUPABASE_URL || '').replace(/\/$/, '');
  return base ? base + '/functions/v1/teacher-cards?forceFunctionRegion=ca-central-1' : '';
};

async function tokenNow(): Promise<string | null> {
  try {
    const got = await getSupabase()?.auth.getSession();
    return got?.data?.session?.access_token || null;
  } catch {
    return null;
  }
}

type Said = { replayed?: unknown; results?: unknown; error?: unknown } | null;

/* One POST. Status 0: no reply came (the network, or one that is not JSON). Nothing about the reply is logged: it holds
   codes. */
async function askOnce(url: string, token: string, body: object): Promise<{ status: number; body: Said }> {
  try {
    const res = await countSend(
      fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          apikey: window.__ENV?.SUPABASE_KEY || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        cache: 'no-store',
        credentials: 'omit',
      }),
    );
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
}

/** One request, under one request_id. A reply that never came is asked once more with the same id, so the server makes
    nothing twice; a sign-in that ran out is renewed once and asked again, the same way. Null: no cards were made. */
export async function askForCards(
  cid: string,
  items: { enrollment_id: string; replaces?: string | null }[],
): Promise<unknown[] | null> {
  const asked = { course_id: cid, items, request_id: crypto.randomUUID() };
  const url = urlOf();
  const token = await tokenNow();
  if (!url || !token) return null;
  let got = await askOnce(url, token, asked);
  if (got.status === 0) got = await askOnce(url, token, asked);
  if (got.status === 401) {
    const renewed = await refreshSupabaseSession().catch(() => null);
    const fresh = renewed?.session?.access_token;
    if (fresh) got = await askOnce(url, fresh, asked);
    else if (typeof showSessionExpiredToast === 'function') showSessionExpiredToast(); // the phone's
  }
  const out = got.body;
  if (got.status === 200 && typeof out?.replayed === 'boolean' && Array.isArray(out.results)) return out.results;
  console.warn('teacher-cards failed:', got.status, typeof out?.error === 'string' ? out.error : '');
  return null;
}
