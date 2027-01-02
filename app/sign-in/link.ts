import type { SignInLink } from '../../data-api/signIn.ts';
import { parseAsks, signInLink } from '../links.ts';
import { isTrial } from '../../data-api/trial.ts';

/** The link that opened this page, and whether the server says it can't be used. Read as the app loads: the server's
    client takes the address apart soon after. */
export const LINK: { readonly kind: SignInLink | null; readonly hasFailed: boolean } = (() => {
  const asks = new URLSearchParams(location.search);
  const sent = new URLSearchParams(location.hash.slice(1));
  const has = (name: string) => asks.has(name) || sent.has(name);
  return { kind: kindOf(sent), hasFailed: has('error') || has('error_code') };
})();

function kindOf(sent: URLSearchParams): SignInLink | null {
  const asks = signInLink(parseAsks(location.search));
  // The first of the two links that change an email: the server sends words back, not a sign-in.
  if (sent.has('message')) return 'half';
  const type = sent.get('type');
  if (asks.reset === '1' || type === 'recovery') return 'reset';
  if (asks.signin === 'google' || asks.signin === 'apple') return asks.signin;
  return asks.confirmed === '1' || type === 'signup' ? 'confirm' : null;
}

/** The splash page's Create an Account opens Sign Up. */
export const WANTS_SIGN_UP = location.hash === '#signup' && !isTrial();

/** Takes the link's codes out of the address and the history. A reload tries nothing again, but while the teacher is
    still choosing a new password it comes back to that. */
export const forgetLink = (isChoosingPassword: boolean): void =>
  history.replaceState(null, '', location.pathname + (isChoosingPassword ? '?reset=1' : ''));
