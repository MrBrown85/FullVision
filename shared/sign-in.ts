// @ts-check
/* shared/sign-in.ts — what the two sign-in screens share.
 *
 * login.html (desktop) and teacher-mobile/index.html (phone) each draw their own
 * sign-in card. The steps behind it live here so the two can't drift:
 * Try Demo Mode, the Restore Account prompt for an account set to be
 * deleted, where a password reset link lands, Check Your Inbox after
 * Create Account, and the teacher's name after a Google sign-in.
 *
 * Used by shared/login-auth.ts. Needs shared/html.ts (esc) and
 * shared/supabase.ts (getSupabase) at call time. */

/* A password reset link opens login.html, which shows Choose a New Password. */
import { esc } from './html.ts';

export function resetPasswordRedirect() {
  return location.origin + '/login.html?reset=1';
}

/* Portals live in user_metadata.portal; absent means teacher. */
export function getPortal(user: SignInUser | null) {
  return (user && user.user_metadata && user.user_metadata.portal) || 'teacher';
}

/* The companion token stored beside gb-demo-mode. It isn't secret; it shows
 * Demo Mode was entered here rather than by setting one flag in DevTools.
 * signOut() in shared/supabase.ts wipes every gb-* key, so both go together. */
export function _demoToken() {
  try {
    return crypto.randomUUID();
  } catch (e) {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  }
}

/* Wipe this device's gb-* state and turn Demo Mode on. With opts.confirm,
 * asks first when there is data to lose and returns false if the teacher
 * says no. The caller decides where to go next. */
export function startDemoMode(opts?: { confirm?: boolean }) {
  const keys = Object.keys(localStorage).filter(function (k) {
    return k.indexOf('gb-') === 0;
  });
  if (opts && opts.confirm) {
    const hasExistingState = keys.some(function (k) {
      // The app before December 29 2026 saved an empty class list as it loaded: nothing to lose.
      if (k === 'gb-courses' && localStorage.getItem(k) === '{}') return false;
      return k !== 'gb-demo-mode' && k !== 'gb-demo-mode-token';
    });
    if (
      hasExistingState &&
      !window.confirm(
        'Demo Mode will erase the FullVision data on this device and load a sample class.\n\n' +
          'Anything not synced to your account will be lost. Continue?',
      )
    ) {
      return false;
    }
  }
  keys.forEach(function (k) {
    localStorage.removeItem(k);
  });
  localStorage.setItem('gb-demo-mode', '1');
  localStorage.setItem('gb-demo-mode-token', _demoToken());
  return true;
}

export function formatDeletionDeadline(deletedAt: string | null) {
  const ts = Date.parse(deletedAt || '');
  if (!isFinite(ts)) return '30 days from now';
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(ts + 30 * 24 * 60 * 60 * 1000));
}

export function showRestoreAccountPrompt(deletionDate: string) {
  return new Promise(function (resolve) {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'restore-account-title');
    overlay.innerHTML = `<div class="confirm-card">
      <div class="confirm-title" id="restore-account-title">Restore Account</div>
      <div class="confirm-message">Your account is scheduled for deletion on ${esc(deletionDate)}. Restore it now?</div>
      <div class="confirm-actions">
        <button class="confirm-cancel" id="restore-continue-btn">Continue deletion</button>
        <button class="confirm-ok primary" id="restore-confirm-btn">Restore</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);

    function close(result: boolean) {
      overlay.remove();
      resolve(result);
    }

    (overlay.querySelector('#restore-confirm-btn') as HTMLElement).focus();
    (overlay.querySelector('#restore-confirm-btn') as HTMLElement).onclick = function () {
      close(true);
    };
    (overlay.querySelector('#restore-continue-btn') as HTMLElement).onclick = function () {
      close(false);
    };
  });
}

/* The page's Supabase client, as this file uses it. */
const signInClient = () => getSupabase() as unknown as SignInClient;

/* The app reads the teacher's name from user_metadata.display_name, which the
 * sign-up form sets. Google fills full_name and name instead, so copy the
 * name across once after a Google sign-in. Returns the user, updated when the
 * copy worked; a failed copy only means the name shows as the email for now. */
export async function ensureDisplayName(user: SignInUser | null) {
  const meta = (user && user.user_metadata) || {};
  if (meta.display_name) return user;
  const name = meta.full_name || meta.name;
  const sb = signInClient();
  if (!name || !sb) return user;
  try {
    const res = await sb.auth.updateUser({ data: { display_name: name } });
    return (res && !res.error && res.data && res.data.user) || user;
  } catch (e) {
    return user;
  }
}

/* Signed in, but bootstrap_teacher failed, so there is no account to open.
 * The sign-in screens show this rather than the database's own message, and
 * never stay silent: before Nov 8, a teacher record left by a deleted sign-in
 * account kept its email and left the teacher on Sign In with no word. */
export const ACCOUNT_OPEN_FAILED =
  "You're signed in, but FullVision couldn't open your account. Try again in a minute. If it keeps happening, email colin.brown04@gmail.com.";

export function accountOpenError(cause: unknown) {
  const err = new Error(ACCOUNT_OPEN_FAILED) as Error & { code?: string; cause?: unknown };
  err.code = 'account_open_failed';
  err.cause = cause;
  return err;
}

export const TOO_LATE =
  'The 30 days to restore this account are over, so it can’t be restored. It is being permanently deleted.';

/* Restores an account. Null once it is kept, or the words for one that is too late: the server takes a Restore for 30
 * days to the moment, and the account goes the night after. Refused, it asks what the account is now, as another device
 * may have restored it first. `closedOn` is the day it was deleted, '' when it isn't. */
export async function restoreOrSayWhy(restore: () => Promise<unknown>, closedOn: () => Promise<string>) {
  try {
    await restore();
    return null;
  } catch (error) {
    if (!error || (error as { code?: string }).code !== 'P0002') throw error;
    return (await closedOn()) ? TOO_LATE : null;
  }
}

/** Restore, as the sign-in screen asks the server for it: null, or TOO_LATE. */
function restoreHere(sb: NonNullable<ReturnType<typeof signInClient>>, asks: object) {
  const ask = async (name: string, what: object) => {
    const { data, error } = await sb.rpc(name, what);
    if (error) throw error;
    return data;
  };
  return restoreOrSayWhy(
    () => ask('restore_teacher', {}),
    async () => (await ask('bootstrap_teacher', asks))?.deleted_at || '',
  );
}

/* After sign-in: if the teacher's account is set to be deleted, ask whether
 * to restore it. Returns true to go on into the app, false to stay on the
 * sign-in screen (the teacher chose Continue deletion and is signed out).
 * showSuccess(msg) is the screen's own success line; ask is its own question,
 * for a screen that doesn't use the one drawn here (data-api/signIn.ts). */
export async function promptRestoreAccount(
  user: SignInUser | null | undefined,
  showSuccess: (msg: string) => void,
  ask: (deletionDate: string) => Promise<unknown> = showRestoreAccountPrompt,
) {
  if (getPortal(user as SignInUser | null) !== 'teacher') return true;
  const sb = signInClient();
  if (!sb) return true;

  const asks = {
    p_email: (user && user.email) || '',
    p_display_name: (user && user.user_metadata && user.user_metadata.display_name) || null,
  };
  const bootRes = await sb.rpc('bootstrap_teacher', asks);
  if (bootRes.error) throw accountOpenError(bootRes.error);

  const teacher = bootRes.data || {};
  if (!teacher.deleted_at) return true;

  const shouldRestore = await ask(formatDeletionDeadline(teacher.deleted_at));
  if (!shouldRestore) {
    try {
      await sb.auth.signOut();
    } catch (e) {
      /* best effort */
    }
    showSuccess('Account deletion left in place. Sign in again within 30 days to restore it.');
    return false;
  }

  const tooLate = await restoreHere(sb, asks);
  if (tooLate) {
    // Never into classes that go that night.
    try {
      await sb.auth.signOut();
    } catch (e) {
      /* best effort */
    }
    showSuccess(tooLate);
    return false;
  }
  showSuccess('Account restored. Redirecting…');
  return true;
}

/* ── After Create Account ──────────────────────────────────────
 * Sign-up ends one of three ways. With email confirmation on (the usual
 * case), Supabase sends a link and the screen shows Check Your Inbox; the
 * link signs the teacher in and opens login.html?confirmed=1, which goes on
 * into the gradebook. With confirmation off, sign-up returns a session and
 * the teacher goes straight in. An address that already has an account
 * comes back with no identities (Supabase sends no email then), so the
 * screen offers Sign In instead of waiting for a link that won't come. */
export function signUpOutcome(data: { session?: unknown; user?: { identities?: unknown[] } | null } | null) {
  if (data && data.session) return 'signed-in';
  const user = data && data.user;
  if (user && Array.isArray(user.identities) && user.identities.length === 0) return 'exists';
  return 'confirm';
}

/* Sign-in refused because the address was never confirmed. */
export function isEmailNotConfirmed(err: { code?: string; message?: string } | null) {
  return !!err && (err.code === 'email_not_confirmed' || /email not confirmed/i.test(err.message || ''));
}

/* Check Your Inbox: shows the address, runs Resend Email with a cooldown
 * (Supabase allows one email a minute), and goes on into the app if the
 * link is opened in another tab of this browser, which shares the session.
 * Returns a function that stops watching. */
export const RESEND_WAIT_SECONDS = 60;

export function startCheckInbox(opts: {
  emailEl: HTMLElement;
  email: string;
  resendBtn: HTMLButtonElement;
  clearMessages: () => void;
  showSuccess: (msg: string) => void;
  showError: (msg: string) => void;
  onSignedIn: (user: object) => void;
  justSent?: boolean;
}) {
  opts.emailEl.textContent = opts.email;
  const btn = opts.resendBtn;
  const label = btn.textContent;
  let timer: number | null = null;

  function cooldown(seconds: number) {
    clearInterval(timer as number);
    btn.disabled = true;
    btn.textContent = 'Resend Email (' + seconds + ')';
    timer = setInterval(function () {
      seconds -= 1;
      if (seconds > 0) {
        btn.textContent = 'Resend Email (' + seconds + ')';
        return;
      }
      clearInterval(timer as number);
      btn.disabled = false;
      btn.textContent = label;
    }, 1000);
  }

  btn.onclick = async function () {
    opts.clearMessages();
    btn.disabled = true;
    btn.textContent = 'Sending...';
    try {
      await resendSignUpEmail(opts.email);
      opts.showSuccess('Sent. Check your inbox again, including the spam folder.');
      cooldown(RESEND_WAIT_SECONDS);
    } catch (err) {
      const wait = /(\d+)\s*seconds?/.exec(((err && (err as Error).message) || '') as string);
      if (wait) {
        opts.showError('Wait a moment before sending another email.');
        cooldown(Number(wait[1]) || RESEND_WAIT_SECONDS);
      } else {
        opts.showError(((err && (err as Error).message) || 'Could not send the email. Please try again.') as string);
        btn.disabled = false;
        btn.textContent = label;
      }
    }
  };
  if (opts.justSent) cooldown(RESEND_WAIT_SECONDS);

  let sub: { unsubscribe(): void } | null = null;
  const sb = signInClient();
  if (sb) {
    sub = sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_IN' && session) opts.onSignedIn(session.user);
    }).data.subscription;
  }

  return function stop() {
    clearInterval(timer as number);
    btn.disabled = false;
    btn.textContent = label;
    btn.onclick = null;
    if (sub) sub.unsubscribe();
  };
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  resetPasswordRedirect,
  getPortal,
  startDemoMode,
  showRestoreAccountPrompt,
  ensureDisplayName,
  ACCOUNT_OPEN_FAILED,
  promptRestoreAccount,
  signUpOutcome,
  isEmailNotConfirmed,
  startCheckInbox,
});

/**
 * The user fields sign-in.ts reads.
 */
export type SignInUser = {
  id?: string;
  email?: string;
  user_metadata?: { portal?: string; display_name?: string; full_name?: string; name?: string };
};

/**
 * The Supabase client as sign-in.ts uses it.
 */
export type SignInClient = {
  auth: {
    updateUser(attrs: object): Promise<{ error?: unknown; data?: { user?: object } }>;
    signOut(): Promise<unknown>;
    onAuthStateChange(cb: (event: string, session: { user: object } | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
  };
  /** bootstrap_teacher answers with the teacher's row; deleted_at is set when they asked to close the account. */
  rpc(name: string, args: object): Promise<{ error?: unknown; data?: { deleted_at?: string | null } | null }>;
};
