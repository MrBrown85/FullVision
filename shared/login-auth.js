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
} from './sign-in.js';

/** @param {unknown} user */
export function portalRedirect(user) {
  var portal = getPortal(user);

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

/** @param {unknown} user */
export function maybePromptRestoreAccount(user) {
  return promptRestoreAccount(user, showSuccess);
}

/* ── Password reset ────────────────────────────────────────────
   The reset email's link signs the teacher in for this one job and opens
   login.html?reset=1 (or the site's front page, which sends it here). The
   page shows Choose a New Password instead of going on to the gradebook.
   Supabase puts the link's tokens, or an error for a used or expired link,
   in the address; the client reads them as the page loads. */
export var RESET_EXPIRED =
  'This reset link has expired or was already used. Enter your email and choose Forgot password? to get a new one.';

export function isResetLink() {
  return new URLSearchParams(location.search).get('reset') === '1' || /(^|[#&])type=recovery(&|$)/.test(location.hash);
}

/* The error Supabase puts in the address for a used or expired link. */
export function linkError() {
  var hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  var query = new URLSearchParams(location.search);
  return hash.get('error') || hash.get('error_code') || query.get('error') || query.get('error_code') || null;
}

export function showResetForm() {
  /** @type {HTMLElement} */ (document.querySelector('.auth-tabs')).hidden = true;
  /** @type {HTMLElement} */ (document.querySelector('.auth-google')).hidden = true;
  /** @type {HTMLElement} */ (document.getElementById('form-signin')).hidden = true;
  /** @type {HTMLElement} */ (document.getElementById('form-signup')).hidden = true;
  /** @type {HTMLElement} */ (document.querySelector('.auth-demo')).hidden = true;
  /** @type {HTMLElement} */ (document.getElementById('form-reset')).hidden = false;
  /** @type {HTMLElement} */ (document.getElementById('rs-password')).focus();
}

/* A link that can't be used: back to Sign In, saying why. The address is
   cleaned so a reload doesn't try the link again. */
export function resetLinkFailed() {
  history.replaceState(null, '', location.pathname);
  switchTab('signin');
  showError(RESET_EXPIRED);
}

/** @param {FvSupabase} sb */
export async function startPasswordReset(sb) {
  if (linkError()) return resetLinkFailed();
  var result = await sb.auth.getSession();
  if (!result.data.session) return resetLinkFailed();
  // The tokens have been read; keep them out of the address bar and history.
  history.replaceState(null, '', location.pathname + '?reset=1');
  showResetForm();
}

/** @param {Event} e */
export async function handleResetSubmit(e) {
  e.preventDefault();
  hideMessages();
  var password = /** @type {HTMLInputElement} */ (document.getElementById('rs-password')).value;
  if (password !== /** @type {HTMLInputElement} */ (document.getElementById('rs-confirm')).value) {
    showError('Passwords do not match.');
    return;
  }
  var btn = /** @type {HTMLButtonElement} */ (document.getElementById('rs-submit'));
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    var sb = /** @type {FvSupabase} */ (getSupabase());
    var result = await sb.auth.updateUser({ password: password });
    if (result.error) throw result.error;
    showSuccess('Your password is changed. Opening FullVision…');
    setTimeout(function () {
      portalRedirect(result.data.user);
    }, 1200);
  } catch (err) {
    showError(/** @type {Error} */ (err).message || 'Could not save the new password. Please try again.');
    btn.disabled = false;
    btn.textContent = 'Save New Password';
  }
}

/* ── Email confirmation ────────────────────────────────────────
   The link in the sign-up email signs the teacher in and opens
   login.html?confirmed=1 (or the front page, which sends it here). The
   page says Opening your gradebook… while the client reads the link's
   tokens, then goes on into the app like any signed-in visit. */
export var CONFIRM_EXPIRED =
  "This link has expired or was already used. Sign in below; if your email isn't confirmed yet, we'll offer to send a new link.";

export function isConfirmLink() {
  return (
    new URLSearchParams(location.search).get('confirmed') === '1' || /(^|[#&])type=signup(&|$)/.test(location.hash)
  );
}

/* Continue with Google comes back to login.html?signin=google: with tokens
   when the teacher went ahead, with an error when they cancelled. */
export var GOOGLE_FAILED = "Google sign-in didn't finish. Try again, or use your email and password below.";

export function isGoogleReturn() {
  return new URLSearchParams(location.search).get('signin') === 'google';
}

/** @param {boolean} hidden */
export function setFormsHidden(hidden) {
  /** @type {HTMLElement} */ (document.querySelector('.auth-tabs')).hidden = hidden;
  /** @type {HTMLElement} */ (document.querySelector('.auth-google')).hidden = hidden;
  /** @type {HTMLElement} */ (document.querySelector('.auth-demo')).hidden = hidden;
  if (hidden) {
    /** @type {HTMLElement} */ (document.getElementById('form-signin')).hidden = true;
    /** @type {HTMLElement} */ (document.getElementById('form-signup')).hidden = true;
  }
}

export function showOpening() {
  setFormsHidden(true);
  /** @type {HTMLElement} */ (document.getElementById('auth-opening')).hidden = false;
}

/** @param {string} [message] */
export function confirmLinkFailed(message) {
  history.replaceState(null, '', location.pathname);
  /** @type {HTMLElement} */ (document.getElementById('auth-opening')).hidden = true;
  setFormsHidden(false);
  switchTab('signin');
  showError(message || CONFIRM_EXPIRED);
}

/* Check Your Inbox, after Create Account or a sign-in the server refused
   because the address isn't confirmed yet. */
/** @type {null | (() => void)} */
export var stopInbox = null;
export var inboxEmail = '';

/**
 * @param {string} email
 * @param {boolean} justSent
 */
export function showInbox(email, justSent) {
  inboxEmail = email;
  setFormsHidden(true);
  var panel = /** @type {HTMLElement} */ (document.getElementById('panel-inbox'));
  panel.hidden = false;
  if (stopInbox) stopInbox();
  stopInbox = startCheckInbox({
    email: email,
    justSent: justSent,
    emailEl: document.getElementById('inbox-email'),
    resendBtn: document.getElementById('inbox-resend'),
    showSuccess: showSuccess,
    showError: showError,
    clearMessages: hideMessages,
    onSignedIn: goIn,
  });
  var title = /** @type {HTMLElement} */ (document.getElementById('inbox-title'));
  title.tabIndex = -1;
  title.focus();
}

/** @param {string} tab */
export function leaveInbox(tab) {
  if (stopInbox) stopInbox();
  stopInbox = null;
  /** @type {HTMLElement} */ (document.getElementById('panel-inbox')).hidden = true;
  setFormsHidden(false);
  switchTab(tab);
}

/* Into the app, after the Restore Account question if the account is set to be deleted. */
/** @param {unknown} user */
export async function goIn(user) {
  if (await maybePromptRestoreAccount(user)) portalRedirect(user);
}

/* ── Redirect if already logged in ─────────────────────────── */
(async function () {
  if (isResetLink()) {
    var resetSb = getSupabase();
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
  var hasConfig = !!(window.__ENV && window.__ENV.SUPABASE_URL && !window.__ENV.SUPABASE_URL.startsWith('__'));
  var isDevOptIn = new URLSearchParams(location.search).get('dev') === '1';
  if (location.hostname === 'localhost' && !hasConfig && isDevOptIn) {
    window.location.href = '/dashboard';
    return;
  }
  var fromGoogle = isGoogleReturn();
  var confirming = isConfirmLink() || fromGoogle;
  var failedMessage = fromGoogle ? GOOGLE_FAILED : CONFIRM_EXPIRED;
  if (confirming && linkError()) return confirmLinkFailed(failedMessage);
  if (confirming) showOpening();
  try {
    var sb = getSupabase();
    if (sb) {
      var result = await sb.auth.getSession();
      var session = result.data.session;
      if (session) {
        var user = fromGoogle ? await ensureDisplayName(session.user) : session.user;
        var shouldRedirect;
        try {
          shouldRedirect = await maybePromptRestoreAccount(user);
        } catch (err) {
          // Signed in, but the account wouldn't open: say so on Sign In.
          return confirmLinkFailed(
            /** @type {string} */ (
              err &&
                /** @type {{ code?: string }} */ (err).code === 'account_open_failed' &&
                /** @type {Error} */ (err).message
            ) || ACCOUNT_OPEN_FAILED,
          );
        }
        if (shouldRedirect) {
          portalRedirect(user);
          return;
        }
        if (confirming) {
          history.replaceState(null, '', location.pathname);
          /** @type {HTMLElement} */ (document.getElementById('auth-opening')).hidden = true;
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
/** @param {string | undefined} tab */
export function switchTab(tab) {
  var isSignIn = tab === 'signin';
  /** @type {HTMLElement} */ (document.getElementById('tab-signin')).classList.toggle('active', isSignIn);
  /** @type {HTMLElement} */ (document.getElementById('tab-signup')).classList.toggle('active', !isSignIn);
  /** @type {HTMLElement} */ (document.getElementById('tab-signin')).setAttribute(
    'aria-selected',
    /** @type {string} */ (/** @type {unknown} */ (isSignIn)),
  );
  /** @type {HTMLElement} */ (document.getElementById('tab-signup')).setAttribute(
    'aria-selected',
    /** @type {string} */ (/** @type {unknown} */ (!isSignIn)),
  );
  /** @type {HTMLElement} */ (document.getElementById('form-signin')).hidden = !isSignIn;
  /** @type {HTMLElement} */ (document.getElementById('form-signup')).hidden = isSignIn;
  hideMessages();
}

export function hideMessages() {
  /** @type {HTMLElement} */ (document.getElementById('auth-error')).classList.remove('visible');
  /** @type {HTMLElement} */ (document.getElementById('auth-success')).classList.remove('visible');
}

/** @param {string} msg */
export function showError(msg) {
  var el = /** @type {HTMLElement} */ (document.getElementById('auth-error'));
  el.textContent = msg;
  el.classList.add('visible');
  /** @type {HTMLElement} */ (document.getElementById('auth-success')).classList.remove('visible');
}

/** @param {string} msg */
export function showSuccess(msg) {
  var el = /** @type {HTMLElement} */ (document.getElementById('auth-success'));
  el.textContent = msg;
  el.classList.add('visible');
  /** @type {HTMLElement} */ (document.getElementById('auth-error')).classList.remove('visible');
}

/* ── Sign In ───────────────────────────────────────────────── */
/** @param {Event} e */
export async function handleSignIn(e) {
  e.preventDefault();
  hideMessages();
  var btn = /** @type {HTMLButtonElement} */ (document.getElementById('si-submit'));
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  var email = /** @type {HTMLInputElement} */ (document.getElementById('si-email')).value.trim();
  try {
    var password = /** @type {HTMLInputElement} */ (document.getElementById('si-password')).value;
    var result = await signIn(email, password);
    var shouldRedirect = await maybePromptRestoreAccount(result.user);
    if (!shouldRedirect) {
      btn.disabled = false;
      btn.textContent = 'Sign In';
      return;
    }
    portalRedirect(result.user);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Sign In';
    if (isEmailNotConfirmed(err)) {
      showInbox(email, false);
      showError("Your email isn't confirmed yet. Open the link we sent, or send a new one.");
      return;
    }
    showError(/** @type {Error} */ (err).message || 'Sign in failed. Please try again.');
  }
}

/* ── Sign Up ───────────────────────────────────────────────── */
/** @param {Event} e */
export async function handleSignUp(e) {
  e.preventDefault();
  hideMessages();
  var password = /** @type {HTMLInputElement} */ (document.getElementById('su-password')).value;
  var confirm = /** @type {HTMLInputElement} */ (document.getElementById('su-confirm')).value;
  if (password !== confirm) {
    showError('Passwords do not match.');
    return;
  }
  var btn = /** @type {HTMLButtonElement} */ (document.getElementById('su-submit'));
  btn.disabled = true;
  btn.textContent = 'Creating account...';
  try {
    var name = /** @type {HTMLInputElement} */ (document.getElementById('su-name')).value.trim();
    var email = /** @type {HTMLInputElement} */ (document.getElementById('su-email')).value.trim();
    var data = await signUp(email, password, name);
    var outcome = signUpOutcome(data);
    btn.disabled = false;
    btn.textContent = 'Create Account';
    if (outcome === 'signed-in') {
      await goIn(data.user);
      return;
    }
    if (outcome === 'exists') {
      switchTab('signin');
      /** @type {HTMLInputElement} */ (document.getElementById('si-email')).value = email;
      /** @type {HTMLElement} */ (document.getElementById('si-password')).focus();
      showError('You already have an account with this email. Sign in below.');
      return;
    }
    /** @type {HTMLInputElement} */ (document.getElementById('su-password')).value = '';
    /** @type {HTMLInputElement} */ (document.getElementById('su-confirm')).value = '';
    showInbox(email, true);
  } catch (err) {
    showError(/** @type {Error} */ (err).message || 'Sign up failed. Please try again.');
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
}

/* ── Continue with Google ──────────────────────────────────── */
/* The page leaves for Google; the teacher comes back to ?signin=google. */
/** @param {HTMLButtonElement} btn */
export async function handleGoogle(btn) {
  hideMessages();
  var label = /** @type {HTMLElement} */ (btn.querySelector('span'));
  btn.disabled = true;
  label.textContent = 'Opening Google…';
  try {
    await signInWithGoogle();
  } catch (err) {
    btn.disabled = false;
    label.textContent = 'Continue with Google';
    showError(
      /** @type {string} */ (err && /** @type {Error} */ (err).message) ||
        "Couldn't open Google sign-in. Please try again.",
    );
  }
}

/* ── Delegated click handler ───────────────────────────────── */
document.addEventListener('click', function (e) {
  var btn = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-action]'));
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
      handleGoogle(/** @type {HTMLButtonElement} */ (btn));
      break;
    case 'inbox-change-email':
      leaveInbox('signup');
      /** @type {HTMLInputElement} */ (document.getElementById('su-email')).select();
      break;
    case 'inbox-signin':
      leaveInbox('signin');
      /** @type {HTMLInputElement} */ (document.getElementById('si-email')).value = inboxEmail;
      /** @type {HTMLElement} */ (document.getElementById('si-password')).focus();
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
  var email = /** @type {HTMLInputElement} */ (document.getElementById('si-email')).value.trim();
  if (!email) {
    showError('Enter your email address first, then click "Forgot password?"');
    return;
  }
  try {
    var sb = /** @type {FvSupabase} */ (getSupabase());
    // The link comes back to this page, which shows Choose a New Password.
    var result = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: resetPasswordRedirect(),
    });
    if (result.error) throw result.error;
    showSuccess('Password reset email sent. Check your inbox.');
  } catch (err) {
    showError(/** @type {Error} */ (err).message || 'Could not send reset email.');
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  portalRedirect,
  RESET_EXPIRED,
  isResetLink,
  linkError,
  showResetForm,
  resetLinkFailed,
  startPasswordReset,
  handleResetSubmit,
  CONFIRM_EXPIRED,
  isConfirmLink,
  GOOGLE_FAILED,
  isGoogleReturn,
  setFormsHidden,
  showOpening,
  confirmLinkFailed,
  showInbox,
  leaveInbox,
  goIn,
  switchTab,
  hideMessages,
  showError,
  showSuccess,
  handleSignIn,
  handleSignUp,
  handleGoogle,
  enterDemoMode,
  handleForgot,
});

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
/** @type {HTMLElement} */ (document.getElementById('form-signin')).addEventListener('submit', handleSignIn);
/** @type {HTMLElement} */ (document.getElementById('form-signup')).addEventListener('submit', handleSignUp);
/** @type {HTMLElement} */ (document.getElementById('form-reset')).addEventListener('submit', handleResetSubmit);

// The splash page's Create an Account link opens the Sign Up tab.
if (window.location.hash === '#signup') switchTab('signup');
