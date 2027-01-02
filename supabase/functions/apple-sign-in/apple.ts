// What FullVision asks Apple about a teacher's Sign in with Apple, over Apple's own two addresses: the token to keep for
// someone who signed in on the app, and that one be given up. Each ask is signed with our key, for the place they signed in.
// No Deno imports, so the tests run it under Node.

const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 10_000;
/** How long one signature is good for, in seconds. */
const GOOD_FOR = 300;

/** Where they signed in, as Apple knows it: the site or the app. */
export const WEB = 'ca.fullvision.web';
export const APP = 'ca.fullvision.teacher';

export type Apple = {
  /** What Apple gives to keep for a code the app was handed, or null when it turns the code down. */
  trade: (code: string) => Promise<string | null>;
  /** Whether Apple took it. One it had ended already counts. */
  end: (client: string, token: string) => Promise<boolean>;
};
export type OurKey = { key: string | undefined; keyId: string | undefined; teamId: string | undefined };

const text = (value: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(value);
const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const part = (value: object): string => base64url(text(JSON.stringify(value)));

/** The .p8 file's text, its lines kept or run together. */
function bytesOf(key: string): Uint8Array<ArrayBuffer> {
  const inner = key.replace(/-----[A-Z ]+-----/g, '').replace(/\\n|\s/g, '');
  return Uint8Array.from(atob(inner), each => each.charCodeAt(0));
}

/** Null without all three of the key, its id and the team's. */
export function makeApple(fetcher: typeof fetch, { key, keyId, teamId }: OurKey): Apple | null {
  if (!key || !keyId || !teamId) return null;

  async function secretFor(client: string): Promise<string> {
    const how = { name: 'ECDSA', namedCurve: 'P-256' };
    const ours = await crypto.subtle.importKey('pkcs8', bytesOf(key!), how, false, ['sign']);
    const now = Math.floor(Date.now() / 1000);
    const says = { iss: teamId, iat: now, exp: now + GOOD_FOR, aud: APPLE, sub: client };
    const signed = `${part({ alg: 'ES256', kid: keyId })}.${part(says)}`;
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ours, text(signed));
    return `${signed}.${base64url(new Uint8Array(signature))}`;
  }

  async function ask(path: string, client: string, more: Record<string, string>): Promise<Response> {
    const body = new URLSearchParams({ client_id: client, client_secret: await secretFor(client), ...more });
    return fetcher(APPLE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }

  return {
    async trade(code) {
      const answer = await ask('/auth/token', APP, { code, grant_type: 'authorization_code' });
      const said: unknown = await answer.json().catch(() => null);
      const token = said && typeof said === 'object' ? (said as { refresh_token?: unknown }).refresh_token : null;
      return answer.status === 200 && typeof token === 'string' && token ? token : null;
    },
    async end(client, token) {
      const answer = await ask('/auth/revoke', client, { token, token_type_hint: 'refresh_token' });
      await answer.body?.cancel();
      return answer.status === 200;
    },
  };
}
