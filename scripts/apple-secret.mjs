/**
 * Makes the secret Supabase asks for so the website can offer Sign in with Apple, and puts it on the clipboard.
 *
 *   node scripts/apple-secret.mjs <team id> [the key's .p8 file]
 *
 * With no file it takes the newest AuthKey_*.p8 in Downloads. Apple lets a secret last six months at most, so it is made again
 * twice a year from the same key. Nothing is sent anywhere, and neither the key nor the secret is printed.
 */
import { execFileSync } from 'node:child_process';
import { createPrivateKey, sign } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const SERVICES_ID = 'ca.fullvision.web';
const DAYS = 180;

const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');

/** The signed secret. `now` is in seconds. */
function makeSecret({ key, keyId, teamId, now }) {
  const claims = {
    iss: teamId,
    iat: now,
    exp: now + DAYS * 86_400,
    aud: 'https://appleid.apple.com',
    sub: SERVICES_ID,
  };
  const words = `${part({ alg: 'ES256', kid: keyId })}.${part(claims)}`;
  const signed = sign('sha256', Buffer.from(words), { key: createPrivateKey(key), dsaEncoding: 'ieee-p1363' });
  return `${words}.${signed.toString('base64url')}`;
}

function newestKey() {
  const folder = join(homedir(), 'Downloads');
  const keys = readdirSync(folder).filter(name => /^AuthKey_\w+\.p8$/.test(name));
  const byAge = keys.map(name => join(folder, name)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return byAge[0];
}

const [teamId, file = newestKey()] = process.argv.slice(2);
const keyId = file && /^AuthKey_(\w+)\.p8$/.exec(basename(file))?.[1];
if (!/^[A-Z0-9]{10}$/.test(teamId ?? '') || !keyId) {
  console.error('Give the 10-letter team id. The key must be a file named AuthKey_….p8, in Downloads or named here.');
  process.exit(2);
}
const now = Math.floor(Date.now() / 1000);
execFileSync('pbcopy', { input: makeSecret({ key: readFileSync(file, 'utf8'), keyId, teamId, now }) });
const last = new Date((now + DAYS * 86_400) * 1000).toLocaleDateString('en-CA', { dateStyle: 'long' });
console.log(
  `The secret is on the clipboard: paste it into Supabase. It works until ${last}. Make a new one before then.`,
);
