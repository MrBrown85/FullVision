// Which database the save tests write to, from the environment. Never the live one.
//
// With nothing set it is a throwaway PostgreSQL on this computer, rebuilt from the repo (local-database.js). With
// FV_SAVES_URL, FV_SAVES_KEY and FV_SAVES_PASSWORD it is a Supabase branch: its address, its publishable key and the
// made-up teacher's password. The tests are the same either way.

const LIVE = 'novsfeqjhbleyyaztmlh';

/** The made-up teacher (seed.sql). */
export const TEACHER = 'teacher.saves@example.com';

/** @param {Record<string, string | undefined>} env */
export function whereToSave(env) {
  const { FV_SAVES_URL: url, FV_SAVES_KEY: key, FV_SAVES_PASSWORD: password } = env;
  const given = [url, key, password].filter(Boolean).length;
  if (!given)
    return {
      isLocal: true,
      // The app takes only an https address. Nothing goes out to this one: the tests answer it (local-api.js).
      url: 'https://local-saves.test',
      key: 'the-local-publishable-key',
      password: 'made-up-for-this-computer',
    };
  if (given < 3) throw new Error('Set all of FV_SAVES_URL, FV_SAVES_KEY and FV_SAVES_PASSWORD, or none.');
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))
    throw new Error('FV_SAVES_URL is a Supabase address: https://<branch>.supabase.co, with nothing after it.');
  if (url.includes(LIVE) || holdsLive(key))
    throw new Error('That is the live database (gradebook-prod). The save tests never write to it.');
  if (/^sb_secret_/.test(key) || claimsOf(key).role === 'service_role')
    throw new Error('FV_SAVES_KEY is a secret key. These tests take the publishable one.');
  return { isLocal: false, url, key, password };
}

/** What an older, signed key says of itself. */
function claimsOf(key) {
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
  } catch {
    return {};
  }
}
const holdsLive = key => key.includes(LIVE) || claimsOf(key).ref === LIVE;
