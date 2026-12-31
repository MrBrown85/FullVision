// @ts-check
/* ── Portal routing ─────────────────────────────────────────────────────────
 * After a successful sign-in, route the user to their interface based on the
 * 'portal' field stored in user_metadata when the account was created.
 *
 * How portals are assigned:
 *   - Teacher accounts: user_metadata.portal = 'teacher' (or absent — defaults to teacher)
 *   - Teacher mobile:   same teacher account, device detection overrides destination
 *   - Student accounts: user_metadata.portal = 'student'  ← set by teacher/admin at invite time
 *   - Parent accounts:  user_metadata.portal = 'parent'   ← set by teacher/admin at invite time
 *
 * To add a new portal: create the directory, add its entry in the switch below,
 * and set the corresponding portal value when creating accounts.
 * ─────────────────────────────────────────────────────────────────────────── */
/* getPortal, startDemoMode, promptRestoreAccount and resetPasswordRedirect
 * live in shared/sign-in.js, which the phone sign-in screen uses too. */
import {
  ACCOUNT_OPEN_FAILED,
  ensureDisplayName,
  getPortal,
  isEmailNotConfirmed,
  promptRestoreAccount,
  resetPasswordRedirect,
  signUpOutcome,
  startCheckInbox,
  startDemoMode,
} from './sign-in.ts';

export function portalRedirect(user: import('./sign-in.ts').SignInUser | null | undefined) {
  const portal = getPortal(user!);

  switch (portal) {
    case 'student':
      return (window.location.href = '/student/');
    case 'parent':
      return (window.location.href = '/parent/');
    case 'teacher':
    default:
      return (window.location.href = teacherAppPath());
  }
}

export function maybePromptRestoreAccount(user: import('./sign-in.ts').SignInUser | null | undefined) {
  return promptRestoreAccount(user, showSuccess);
}

/* ── Password reset ────────────────────────────────────────────
   The reset email's link signs the teacher in for this one job and opens
   login.html?reset=1 (or the site's front page, which sends it here). The
   page shows Choose a New Password instead of going on to the gradebook.
   Supabase puts the link's tokens, or an error for a used or expired link,
   in the address; the client reads them as the page loads. */
export const RESET_EXPIRED =
  'This reset link has expired or was already used. Enter your email and choose Forgot password? to get a new one.';

export function isResetLink() {
  return new URLSearchParams(location.search).get('reset') === '1' || /(^|[#&])type=recovery(&|$)/.test(location.hash);
}

/* The error Supabase puts in the address for a used or expired link. */
export function linkError() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(location.search);
  return hash.get('error') || hash.get('error_code') || query.get('error') || query.get('error_code') || null;
}

export function showResetForm() {
  (document.querySelector('.auth-tabs') as HTMLElement).hidden = true;
  (document.querySelector('.auth-google') as HTMLElement).hidden = true;
  (document.getElementById('form-signin') as HTMLElement).hidden = true;
  (document.getElementById('form-signup') as HTMLElement).hidden = true;
  (document.querySelector('.auth-demo') as HTMLElement).hidden = true;
  (document.getElementById('form-reset') as HTMLElement).hidden = false;
  (document.getElementById('rs-password') as HTMLElement).focus();
}

/* A link that can't be used: back to Sign In, saying why. The address is
   cleaned so a reload doesn't try the link again. */
export function resetLinkFailed() {
  history.replaceState(null, '', location.pathname);
  switchTab('signin');
  showError(RESET_EXPIRED);
}

export async function startPasswordReset(sb: FvSupabase) {
  if (linkError()) return resetLinkFailed();
  const result = await sb.auth.getSession();
  if (!result.data.session) return resetLinkFailed();
  // The tokens have been read; keep them out of the address bar and history.
  history.replaceState(null, '', location.pathname + '?reset=1');
  showResetForm();
}

export async function handleResetSubmit(e: Event) {
  e.preventDefault();
  hideMessages();
  const password = (document.getElementById('rs-password') as HTMLInputElement).value;
  if (password !== (document.getElementById('rs-confirm') as HTMLInputElement).value) {
    showError('Passwords do not match.');
    return;
  }
  const btn = document.getElementById('rs-submit') as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    const sb = getSupabase() as FvSupabase;
    const result = await sb.auth.updateUser({ password: password });
    if (result.error) throw result.error;
    showSuccess('Your password is changed. Opening FullVision…');
    setTimeout(function () {
      portalRedirect(result.data.user);
    }, 1200);
  } catch (err) {
    showError((err as Error).message || 'Could not save the new password. Please try again.');
    btn.disabled = false;
    btn.textContent = 'Save New Password';
  }
}

/* ── Email confirmation ────────────────────────────────────────
   The link in the sign-up email signs the teacher in and opens
   login.html?confirmed=1 (or the front page, which sends it here). The
   page says Opening your gradebook… while the client reads the link's
   tokens, then goes on into the app like any signed-in visit. */
export const CONFIRM_EXPIRED =
  "This link has expired or was already used. Sign in below; if your email isn't confirmed yet, we'll offer to send a new link.";

export function isConfirmLink() {
  return (
    new URLSearchParams(location.search).get('confirmed') === '1' || /(^|[#&])type=signup(&|$)/.test(location.hash)
  );
}

/* Continue with Google comes back to login.html?signin=google: with tokens
   when the teacher went ahead, with an error when they cancelled. */
export const GOOGLE_FAILED = "Google sign-in didn't finish. Try again, or use your email and password below.";

export function isGoogleReturn() {
  return new URLSearchParams(location.search).get('signin') === 'google';
}

export function setFormsHidden(hidden: boolean) {
  (document.querySelector('.auth-tabs') as HTMLElement).hidden = hidden;
  (document.querySelector('.auth-google') as HTMLElement).hidden = hidden;
  (document.querySelector('.auth-demo') as HTMLElement).hidden = hidden;
  if (hidden) {
    (document.getElementById('form-signin') as HTMLElement).hidden = true;
    (document.getElementById('form-signup') as HTMLElement).hidden = true;
  }
}

export function showOpening() {
  setFormsHidden(true);
  (document.getElementById('auth-opening') as HTMLElement).hidden = false;
}

export function confirmLinkFailed(message: string) {
  history.replaceState(null, '', location.pathname);
  (document.getElementById('auth-opening') as HTMLElement).hidden = true;
  setFormsHidden(false);
  switchTab('signin');
  showError(message || CONFIRM_EXPIRED);
}

/* Check Your Inbox, after Create Account or a sign-in the server refused
   because the address isn't confirmed yet. */
export let stopInbox: null | (() => void) = null;
export let inboxEmail = '';

export function showInbox(email: string, justSent: boolean) {
  inboxEmail = email;
  setFormsHidden(true);
  const panel = document.getElementById('panel-inbox') as HTMLElement;
  panel.hidden = false;
  const emailEl = document.getElementById('inbox-email');
  const resendBtn = document.getElementById('inbox-resend') as HTMLButtonElement | null;
  if (!emailEl || !resendBtn) return;
  if (stopInbox) stopInbox();
  stopInbox = startCheckInbox({
    email: email,
    justSent: justSent,
    emailEl: emailEl,
    resendBtn: resendBtn,
    showSuccess: showSuccess,
    showError: showError,
    clearMessages: hideMessages,
    onSignedIn: goIn,
  });
  const title = document.getElementById('inbox-title') as HTMLElement;
  title.tabIndex = -1;
  title.focus();
}

export function leaveInbox(tab: string) {
  if (stopInbox) stopInbox();
  stopInbox = null;
  (document.getElementById('panel-inbox') as HTMLElement).hidden = true;
  setFormsHidden(false);
  switchTab(tab);
}

/* Into the app, after the Restore Account question if the account is set to be deleted. */
export async function goIn(user: import('./sign-in.ts').SignInUser | null | undefined) {
  if (await maybePromptRestoreAccount(user)) portalRedirect(user);
}

/* ── Redirect if already logged in ─────────────────────────── */
(async function () {
  if (isResetLink()) {
    const resetSb = getSupabase();
    if (resetSb) {
      try {
        await startPasswordReset(resetSb);
      } catch (e) {
        resetLinkFailed();
      }
    } else {
      resetLinkFailed();
    }
    return;
  }
  // Opt-in demo via URL: /login.html?demo=1 wipes local state, sets the demo
  // flag, and drops the user at the dashboard with Science 8 auto-seeded.
  // Useful for testing and for sharing a "just works" local link.
  if (new URLSearchParams(location.search).get('demo') === '1') {
    startDemoMode();
    window.location.href = teacherAppPath();
    return;
  }
  // Dev mode: only skip login on localhost when explicitly opted in with ?dev=1
  const hasConfig = !!(window.__ENV && window.__ENV.SUPABASE_URL && !window.__ENV.SUPABASE_URL.startsWith('__'));
  const isDevOptIn = new URLSearchParams(location.search).get('dev') === '1';
  if (location.hostname === 'localhost' && !hasConfig && isDevOptIn) {
    window.location.href = '/dashboard';
    return;
  }
  const fromGoogle = isGoogleReturn();
  const confirming = isConfirmLink() || fromGoogle;
  const failedMessage = fromGoogle ? GOOGLE_FAILED : CONFIRM_EXPIRED;
  if (confirming && linkError()) return confirmLinkFailed(failedMessage);
  if (confirming) showOpening();
  try {
    const sb = getSupabase();
    if (sb) {
      const result = await sb.auth.getSession();
      const session = result.data.session;
      if (session) {
        const user = fromGoogle ? await ensureDisplayName(session.user!) : session.user;
        let shouldRedirect;
        try {
          shouldRedirect = await maybePromptRestoreAccount(user);
        } catch (err) {
          // Signed in, but the account wouldn't open: say so on Sign In.
          return confirmLinkFailed(
            ((err && (err as { code?: string }).code === 'account_open_failed' && (err as Error).message) as string) ||
              ACCOUNT_OPEN_FAILED,
          );
        }
        if (shouldRedirect) {
          portalRedirect(user);
          return;
        }
        if (confirming) {
          history.replaceState(null, '', location.pathname);
          (document.getElementById('auth-opening') as HTMLElement).hidden = true;
          setFormsHidden(false);
          switchTab('signin');
        }
        return;
      }
    }
  } catch (e) {
    /* not logged in, stay on page */
  }
  if (confirming) confirmLinkFailed(failedMessage);
})();

/* ── Tab switching ─────────────────────────────────────────── */
export function switchTab(tab: string | undefined) {
  const isSignIn = tab === 'signin';
  (document.getElementById('tab-signin') as HTMLElement).classList.toggle('active', isSignIn);
  (document.getElementById('tab-signup') as HTMLElement).classList.toggle('active', !isSignIn);
  (document.getElementById('tab-signin') as HTMLElement).setAttribute('aria-selected', isSignIn as unknown as string);
  (document.getElementById('tab-signup') as HTMLElement).setAttribute('aria-selected', !isSignIn as unknown as string);
  (document.getElementById('form-signin') as HTMLElement).hidden = !isSignIn;
  (document.getElementById('form-signup') as HTMLElement).hidden = isSignIn;
  hideMessages();
}

export function hideMessages() {
  (document.getElementById('auth-error') as HTMLElement).classList.remove('visible');
  (document.getElementById('auth-success') as HTMLElement).classList.remove('visible');
}

export function showError(msg: string) {
  const el = document.getElementById('auth-error') as HTMLElement;
  el.textContent = msg;
  el.classList.add('visible');
  (document.getElementById('auth-success') as HTMLElement).classList.remove('visible');
}

export function showSuccess(msg: string) {
  const el = document.getElementById('auth-success') as HTMLElement;
  el.textContent = msg;
  el.classList.add('visible');
  (document.getElementById('auth-error') as HTMLElement).classList.remove('visible');
}

/* ── Sign In ───────────────────────────────────────────────── */
export async function handleSignIn(e: Event) {
  e.preventDefault();
  hideMessages();
  const btn = document.getElementById('si-submit') as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  const email = (document.getElementById('si-email') as HTMLInputElement).value.trim();
  try {
    const password = (document.getElementById('si-password') as HTMLInputElement).value;
    const result = await signIn(email, password);
    const shouldRedirect = await maybePromptRestoreAccount(result.user);
    if (!shouldRedirect) {
      btn.disabled = false;
      btn.textContent = 'Sign In';
      return;
    }
    portalRedirect(result.user);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Sign In';
    if (isEmailNotConfirmed(err as { code?: string; message?: string })) {
      showInbox(email, false);
      showError("Your email isn't confirmed yet. Open the link we sent, or send a new one.");
      return;
    }
    showError((err as Error).message || 'Sign in failed. Please try again.');
  }
}

/* ── Sign Up ───────────────────────────────────────────────── */
export async function handleSignUp(e: Event) {
  e.preventDefault();
  hideMessages();
  const password = (document.getElementById('su-password') as HTMLInputElement).value;
  const confirm = (document.getElementById('su-confirm') as HTMLInputElement).value;
  if (password !== confirm) {
    showError('Passwords do not match.');
    return;
  }
  const btn = document.getElementById('su-submit') as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = 'Creating account...';
  try {
    const name = (document.getElementById('su-name') as HTMLInputElement).value.trim();
    const email = (document.getElementById('su-email') as HTMLInputElement).value.trim();
    const data = await signUp(email, password, name);
    const outcome = signUpOutcome(data);
    btn.disabled = false;
    btn.textContent = 'Create Account';
    if (outcome === 'signed-in') {
      await goIn(data.user);
      return;
    }
    if (outcome === 'exists') {
      switchTab('signin');
      (document.getElementById('si-email') as HTMLInputElement).value = email;
      (document.getElementById('si-password') as HTMLElement).focus();
      showError('You already have an account with this email. Sign in below.');
      return;
    }
    (document.getElementById('su-password') as HTMLInputElement).value = '';
    (document.getElementById('su-confirm') as HTMLInputElement).value = '';
    showInbox(email, true);
  } catch (err) {
    showError((err as Error).message || 'Sign up failed. Please try again.');
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
}

/* ── Continue with Google ──────────────────────────────────── */
/* The page leaves for Google; the teacher comes back to ?signin=google. */
export async function handleGoogle(btn: HTMLButtonElement) {
  hideMessages();
  const label = btn.querySelector('span') as HTMLElement;
  btn.disabled = true;
  label.textContent = 'Opening Google…';
  try {
    await signInWithGoogle();
  } catch (err) {
    btn.disabled = false;
    label.textContent = 'Continue with Google';
    showError(((err && (err as Error).message) as string) || "Couldn't open Google sign-in. Please try again.");
  }
}

/* ── Delegated click handler ───────────────────────────────── */
document.addEventListener('click', function (e) {
  const btn = (e.target as Element).closest('[data-action]') as HTMLElement | null;
  if (!btn) return;
  switch (btn.dataset.action) {
    case 'switch-tab':
      switchTab(btn.dataset.tab);
      break;
    case 'forgot-password':
      e.preventDefault();
      handleForgot();
      break;
    case 'google-sign-in':
      handleGoogle(btn as HTMLButtonElement);
      break;
    case 'inbox-change-email':
      leaveInbox('signup');
      (document.getElementById('su-email') as HTMLInputElement).select();
      break;
    case 'inbox-signin':
      leaveInbox('signin');
      (document.getElementById('si-email') as HTMLInputElement).value = inboxEmail;
      (document.getElementById('si-password') as HTMLElement).focus();
      break;
    case 'enter-demo-mode':
      e.preventDefault();
      enterDemoMode();
      break;
  }
});

/* ── Demo mode — bypass Supabase auth, run local-only with seeded data ── */
export function enterDemoMode() {
  if (!startDemoMode({ confirm: true })) return;
  // A phone opens the phone app; anything bigger, the desktop app.
  window.location.href = teacherAppPath();
}

/* ── Forgot password ───────────────────────────────────────── */
export async function handleForgot() {
  hideMessages();
  const email = (document.getElementById('si-email') as HTMLInputElement).value.trim();
  if (!email) {
    showError('Enter your email address first, then click "Forgot password?"');
    return;
  }
  try {
    const sb = getSupabase() as FvSupabase;
    // The link comes back to this page, which shows Choose a New Password.
    const result = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: resetPasswordRedirect(),
    });
    if (result.error) throw result.error;
    showSuccess('Password reset email sent. Check your inbox.');
  } catch (err) {
    showError((err as Error).message || 'Could not send reset email.');
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { switchTab });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  maybePromptRestoreAccount: {
    get: () => maybePromptRestoreAccount,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (maybePromptRestoreAccount = value),
    configurable: true,
  },
});

/* ── Form submit listeners ── */
(document.getElementById('form-signin') as HTMLElement).addEventListener('submit', handleSignIn);
(document.getElementById('form-signup') as HTMLElement).addEventListener('submit', handleSignUp);
(document.getElementById('form-reset') as HTMLElement).addEventListener('submit', handleResetSubmit);

// The splash page's Create an Account link opens the Sign Up tab.
if (window.location.hash === '#signup') switchTab('signup');
