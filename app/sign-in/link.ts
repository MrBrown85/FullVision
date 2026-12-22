import type { SignInLink } from '../../data-api/signIn.ts';

/** The link that opened this page, and whether the server says it can't be used. Read as the app loads: the server's
    client takes the address apart soon after. */
export const LINK: { readonly kind: SignInLink | null; readonly hasFailed: boolean } = (() => {
  const asks = new URLSearchParams(location.search);
  const sent = new URLSearchParams(location.hash.slice(1));
  const has = (name: string) => asks.has(name) || sent.has(name);
  return { kind: kindOf(asks, sent.get('type')), hasFailed: has('error') || has('error_code') };
})();

function kindOf(asks: URLSearchParams, type: string | null): SignInLink | null {
  if (asks.get('reset') === '1' || type === 'recovery') return 'reset';
  if (asks.get('signin') === 'google') return 'google';
  return asks.get('confirmed') === '1' || type === 'signup' ? 'confirm' : null;
}

/** The splash page's Create an Account opens Sign Up. */
export const WANTS_SIGN_UP = location.hash === '#signup';

/** Takes the link out of the address, so a reload doesn't try it again and its codes aren't kept in the history. */
export const forgetLink = (): void => history.replaceState(null, '', location.pathname);
