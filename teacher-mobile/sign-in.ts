// @ts-check
/* sign-in.ts: the phone's own sign-in screen (#m-auth in index.html). Each step is the door's (data-api/signIn.ts), which
   says where it leaves the teacher and what to tell them; this draws it. Opened by shell.ts when nobody is signed in. */
import type { SignInStep } from '../data-api/signIn.ts';
import {
  continueWithApple,
  continueWithGoogle,
  createAccount,
  RESEND_WAIT,
  resendLink,
  sendResetLink,
  signInWithPassword,
  startDemo,
  whenConfirmed,
} from '../data-api/signIn.ts';
import { showRestoreAccountPrompt } from '../shared/sign-in.ts';

/** Into the app: what shell.ts does once someone is signed in. */
let enter: () => Promise<void> = async () => {};

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const typed = (id: string) => el<HTMLInputElement>(id).value;
/** The question about an account set to be deleted, drawn over this screen. */
const askRestore = (day: string) => showRestoreAccountPrompt(day) as Promise<boolean>;

/* ── The two lines above the form ─────────────────────────────── */
function say(id: 'm-auth-error' | 'm-auth-success', words: string) {
  clearMessages();
  el(id).textContent = words;
  el(id).classList.add('visible');
}

function clearMessages() {
  el('m-auth-error').classList.remove('visible');
  el('m-auth-success').classList.remove('visible');
}

function sayStep(step: SignInStep) {
  if (step.problem) say('m-auth-error', step.problem);
  else if (step.news) say('m-auth-success', step.news);
}

/* ── Sign In and Create Account ───────────────────────────────── */
function showTab(tab: string) {
  el('m-form-signin').hidden = tab !== 'signin';
  el('m-form-signup').hidden = tab === 'signin';
  document.querySelectorAll('.m-auth-tabs .m-seg-btn').forEach(button => {
    const isOn = button.getAttribute('data-tab') === tab;
    button.classList.toggle('m-seg-active', isOn);
    button.setAttribute('aria-selected', String(isOn));
  });
  clearMessages();
}

function openSignInFor(email: string) {
  showTab('signin');
  el<HTMLInputElement>('m-si-email').value = email;
  el('m-si-password').focus();
}

/** Goes where a step leaves the teacher, and says its words. The buttons are given back unless the app opened. */
async function follow(step: SignInStep) {
  sayStep(step);
  if (step.to !== 'app') return;
  stopInbox();
  await enter();
}

async function whileBusy(id: string, words: string, act: () => Promise<void>) {
  const button = el<HTMLButtonElement>(id);
  const label = button.textContent;
  button.disabled = true;
  button.textContent = words;
  try {
    await act();
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

async function signIn() {
  clearMessages();
  const email = typed('m-si-email').trim();
  const password = typed('m-si-password');
  if (!email || !password) return say('m-auth-error', 'Please enter email and password.');
  await whileBusy('m-si-submit', 'Signing in...', async () => {
    const step = await signInWithPassword(email, password, askRestore);
    if (step.to === 'inbox') showInbox(email, false);
    await follow(step);
  });
}

async function signUp() {
  clearMessages();
  const password = typed('m-su-password');
  if (password !== typed('m-su-confirm')) return say('m-auth-error', 'Passwords do not match.');
  const email = typed('m-su-email').trim();
  await whileBusy('m-su-submit', 'Creating account...', async () => {
    const step = await createAccount({ name: typed('m-su-name').trim(), email, password }, askRestore);
    if (step.to === 'signIn' && step.problem) openSignInFor(email); // they have an account already
    if (step.to === 'inbox') {
      el<HTMLInputElement>('m-su-password').value = '';
      el<HTMLInputElement>('m-su-confirm').value = '';
      showInbox(email, true);
    }
    await follow(step);
  });
}

async function forgot() {
  clearMessages();
  const email = typed('m-si-email').trim();
  if (!email) return say('m-auth-error', 'Enter your email address first, then tap "Forgot password?"');
  sayStep(await sendResetLink(email));
}

/* Leaves for Google or Apple and comes back to login.html, which signs the teacher in and opens this app again on a phone. */
async function leaveFor(company: 'Google' | 'Apple', button: HTMLButtonElement) {
  clearMessages();
  const label = button.querySelector('span') as HTMLElement;
  button.disabled = true;
  label.textContent = `Opening ${company}…`;
  const step = await (company === 'Google' ? continueWithGoogle() : continueWithApple());
  if (step.to === 'away') return;
  button.disabled = false;
  label.textContent = `Continue with ${company}`;
  sayStep(step);
}

/* ── Check Your Inbox ─────────────────────────────────────────
   After Create Account, or a sign-in refused because the address isn't confirmed. The confirmation link signs the
   teacher in, and opened in another tab of this browser it brings this screen into the app too. */
let inboxEmail = '';
let stopWatching = () => {};
let countdown = 0;

function setFormsHidden(isHidden: boolean) {
  for (const part of ['tabs', 'google', 'demo'])
    (document.querySelector('.m-auth-' + part) as HTMLElement).hidden = isHidden;
  if (!isHidden) return;
  el('m-form-signin').hidden = true;
  el('m-form-signup').hidden = true;
}

function showInbox(email: string, isJustSent: boolean) {
  stopInbox();
  inboxEmail = email;
  setFormsHidden(true);
  el('m-panel-inbox').hidden = false;
  el('m-inbox-email').textContent = email;
  setResend(isJustSent ? RESEND_WAIT : 0);
  stopWatching = whenConfirmed(askRestore, follow);
  el('m-inbox-title').focus();
}

/** Resend Email, or the seconds until another may go. */
function setResend(seconds: number) {
  clearInterval(countdown);
  const button = el<HTMLButtonElement>('m-inbox-resend');
  const draw = () => {
    button.disabled = seconds > 0;
    button.textContent = seconds > 0 ? `Resend Email (${seconds})` : 'Resend Email';
  };
  draw();
  if (!seconds) return;
  countdown = setInterval(() => {
    seconds -= 1;
    draw();
    if (seconds <= 0) clearInterval(countdown);
  }, 1000);
}

async function resend() {
  clearMessages();
  const button = el<HTMLButtonElement>('m-inbox-resend');
  button.disabled = true;
  button.textContent = 'Sending...';
  const step = await resendLink(inboxEmail);
  sayStep(step);
  setResend(step.wait);
}

function stopInbox() {
  clearInterval(countdown);
  stopWatching();
  stopWatching = () => {};
}

function leaveInbox(tab: string) {
  stopInbox();
  el('m-panel-inbox').hidden = true;
  setFormsHidden(false);
  showTab(tab);
}

/* ── What a tap does ──────────────────────────────────────────── */
const TAPS: Record<string, (button: HTMLElement) => unknown> = {
  'm-auth-tab': button => showTab(button.getAttribute('data-tab') as string),
  'm-auth-forgot': forgot,
  'm-google-sign-in': button => leaveFor('Google', button as HTMLButtonElement),
  'm-apple-sign-in': button => leaveFor('Apple', button as HTMLButtonElement),
  'm-inbox-change-email': () => {
    leaveInbox('signup');
    el<HTMLInputElement>('m-su-email').select();
  },
  'm-inbox-signin': () => {
    leaveInbox('signin');
    openSignInFor(inboxEmail);
  },
  // This page starts again, into the sample class.
  'm-enter-demo-mode': () => startDemo(true) && location.reload(),
};

/** Shows the sign-in screen. `then` opens the app, once someone is signed in. */
export function openSignIn(then: () => Promise<void>) {
  enter = then;
  el('m-auth').style.display = '';
  el('m-app').style.display = 'none';
  document.addEventListener('click', e => {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    const tap = button && TAPS[button.getAttribute('data-action') as string];
    if (!tap) return;
    if (button.tagName === 'A') e.preventDefault();
    tap(button);
  });
  el('m-inbox-resend').addEventListener('click', resend);
  el('m-form-signin').addEventListener('submit', e => (e.preventDefault(), signIn()));
  el('m-form-signup').addEventListener('submit', e => (e.preventDefault(), signUp()));
}

/** Takes the sign-in screen away, for the app under it. */
export function closeSignIn() {
  const screen = el('m-auth');
  screen.classList.add('m-auth-exit');
  setTimeout(() => (screen.style.display = 'none'), 300);
  el('m-app').style.display = '';
}
