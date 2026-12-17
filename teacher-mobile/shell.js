// @ts-check
/* page-mobile.js — Mobile companion app shell
   Manages tab bar, navigation stacks, and event delegation */

import { MGradeLook } from './grade-look.js';
import { MMarkUp } from './markup.js';
import { MObserve } from './tab-observe.js';
import { MPullRefresh } from './pull-refresh.js';
import { MScreenKeep } from './screen-keep.js';
import { MStudents } from './tab-students.js';
import { MSweep } from './sweep.js';
import { MTabBar } from './tab-bar.js';
import { MTabSlide } from './tab-slide.js';
import { courseLoadFailed } from '../shared/data.js';
import { _classUnavailable, classStateScreen } from '../shared/class-state.js';
import {
  isEmailNotConfirmed,
  promptRestoreAccount,
  resetPasswordRedirect,
  signUpOutcome,
  startCheckInbox,
  startDemoMode,
} from '../shared/sign-in.js';

(function () {
  'use strict';

  var MC = window.MComponents;
  var APP_VERSION = '1.0';
  var _activeTab = 'students';
  /** @type {Record<string, string[]>} */
  var _navStacks = { students: [], observe: [], grade: [], bulletins: [] };
  // Where each tab was left: scroll, card, and the screens open on it.
  /** @type {Record<string, PhoneTabState | null>} */
  var _tabState = { students: null, observe: null, grade: null, bulletins: null };
  var _cid = /** @type {string} */ (/** @type {unknown} */ (null)); // set when the app boots, before any screen reads it
  var _searchTimer = /** @type {number | null} */ (null);
  // The student whose page opened the current grading screen (Grade button).
  /** @type {string | null} */
  var _gradeReturnSid = null;
  var _userEmail = '';
  var _userName = '';
  // Set when Back here calls history.back(), so that popstate is not a second Back.
  var _ignorePop = false;
  // A swipe back in progress.
  var _swipeActive = false;

  /* ── Boot ───────────────────────────────────────────────────── */
  async function boot() {
    // Check auth: show login screen or proceed to app
    var hasSession = false;
    try {
      var sb = typeof getSupabase === 'function' ? getSupabase() : null;
      // Demo Mode runs local-only, like the desktop app's requireAuth: with
      // Supabase configured it used to land on the sign-in screen.
      if (typeof isDemoMode === 'function' && isDemoMode()) {
        hasSession = true;
        _userName = 'Demo Teacher';
      } else if (sb) {
        var result =
          /** @type {{ data: { session: { user: { email?: string, user_metadata?: { display_name?: string } } } } }} */ (
            /** @type {unknown} */ (await sb.auth.getSession())
          );
        hasSession = !!(result && result.data && result.data.session);
        if (hasSession && result.data.session.user) {
          _userEmail = result.data.session.user.email || '';
          _userName =
            (result.data.session.user.user_metadata && result.data.session.user.user_metadata.display_name) || '';
        }
      } else {
        // Local dev — no Supabase, skip auth
        hasSession = true;
      }
    } catch (e) {
      console.warn('Auth check failed:', e);
      // Do not grant session on network error — show auth screen so the
      // teacher can sign in once connectivity is restored.
    }

    if (!hasSession) {
      _showAuth();
      return; // Don't boot app — wait for sign-in
    }

    _hideAuth();
    _resetHistory();
    await _bootApp();
  }

  async function _bootApp() {
    await initAllCourses();
    _cid = getActiveCourse();
    await initData(_cid);
    if (typeof loadSeedIfNeeded === 'function') await loadSeedIfNeeded();
    if (typeof migrateAllStudents === 'function') migrateAllStudents();

    MC.setupOfflineDetection();
    // The tab the teacher last used on this device; Students the first time.
    _activeTab = MTabBar.saved();
    MTabBar.paint(_activeTab);
    _renderTab(_activeTab);
    _bindEvents();
    // Add Work, Then Grade It opens the grader on the work just filed (S7-F3).
    if (window.MAddWork) {
      MAddWork.configure({
        onGrade: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
          if (cid === _cid) _openGraderAt(sid, aid, true);
        },
      });
    }
    // Split a Scan (B7): a class switched there is the app's class too.
    if (window.MSplitScan)
      MSplitScan.configure({
        onClass: function (/** @type {string} */ cid) {
          _cid = cid;
          _tabState = { students: null, observe: null, grade: null };
          _gradeReturnSid = null;
        },
        onClose: function () {
          _renderTab(_activeTab);
        },
      });
    _bindEdgeSwipe();

    _hideLoader();
    MPullRefresh.init(_doRefresh);
    // The teacher's other classes load in the background, so switching to one doesn't start from nothing.
    if (typeof preloadClasses === 'function') {
      var preload = function () {
        preloadClasses();
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(preload, { timeout: 3000 });
      else setTimeout(preload, 1500);
    }

    // Register mobile re-render callback for cross-device sync
    if (window.GB && window.GB.registerMobileRerender) {
      window.GB.registerMobileRerender(function () {
        // A sweep in progress redraws in place instead of losing its place.
        if (_activeTab === 'observe' && MSweep.isOpen()) {
          MSweep.refresh();
          return;
        }
        _rerenderActiveTab();
      });
    }
  }

  /* ── History ─────────────────────────────────────────────────
     The app's root entry, then a guard entry: a back press at the root
     lands on the root entry and the guard is put back, so the browser never
     leaves the app. Each pushed screen adds an entry {m: depth}. */
  function _resetHistory() {
    history.replaceState({ m: 0 }, '', location.pathname);
    history.pushState({ m: 0, guard: true }, '');
  }

  // Pull to refresh's reload (teacher-mobile/pull-refresh.js).
  async function _doRefresh() {
    try {
      // refreshFromSupabase was removed, so this used to reload nothing and
      // still say "Synced". It now reloads the class and reports the result.
      var timeout = new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error('timeout'));
        }, 8000);
      });
      await Promise.race([Promise.all([retryActiveCourseLoad(), window.MBulletins && MBulletins.refresh()]), timeout]);
      if (courseLoadFailed(getActiveCourse())) throw new Error('could not reach the server');
    } catch (e) {
      console.warn('Pull-to-refresh error:', e);
      // prettier-ignore
      var msg = /** @type {Error} */ (e).message === 'timeout' ? 'Sync timed out' : 'Refresh failed — ' + (/** @type {Error} */ (e).message || 'unknown error');
      MC.showToast(msg);
    }
  }

  /* ── Auth screen ──────────────────────────────────────────── */
  function _hideLoader() {
    var el = /** @type {HTMLElement} */ (document.getElementById('m-loading'));
    if (!el || el.style.display === 'none') return;
    el.classList.add('is-done');
    setTimeout(function () {
      el.style.display = 'none';
    }, 250);
  }

  function _showAuth() {
    _hideLoader();
    var auth = document.getElementById('m-auth');
    var app = document.getElementById('m-app');
    if (auth) auth.style.display = '';
    if (app) app.style.display = 'none';
    _bindAuthEvents();
  }

  function _hideAuth() {
    var auth = /** @type {HTMLElement} */ (document.getElementById('m-auth'));
    var app = document.getElementById('m-app');
    if (auth) {
      auth.classList.add('m-auth-exit');
      setTimeout(function () {
        auth.style.display = 'none';
      }, 300);
    }
    if (app) app.style.display = '';
  }

  function _authError(/** @type {string} */ msg) {
    var el = document.getElementById('m-auth-error');
    var success = document.getElementById('m-auth-success');
    if (el) {
      el.textContent = msg;
      el.classList.add('visible');
    }
    if (success) success.classList.remove('visible');
  }

  function _authSuccess(/** @type {string} */ msg) {
    var el = document.getElementById('m-auth-success');
    var err = document.getElementById('m-auth-error');
    if (el) {
      el.textContent = msg;
      el.classList.add('visible');
    }
    if (err) err.classList.remove('visible');
  }

  function _authClearMessages() {
    var err = document.getElementById('m-auth-error');
    var success = document.getElementById('m-auth-success');
    if (err) err.classList.remove('visible');
    if (success) success.classList.remove('visible');
  }

  function _bindAuthEvents() {
    // Tab switching
    document.addEventListener('click', function _authClick(e) {
      var target = /** @type {HTMLInputElement | null} */ (
        /** @type {HTMLElement} */ (e.target).closest('[data-action]')
      );
      if (!target) return;
      var action = /** @type {string} */ (target.getAttribute('data-action'));

      if (action === 'm-auth-tab') {
        _authShowTab(/** @type {string} */ (target.getAttribute('data-tab')));
      }

      if (action === 'm-auth-forgot') {
        e.preventDefault();
        _handleForgot();
      }

      if (action === 'm-google-sign-in') {
        _handleGoogle(target);
      }

      if (action === 'm-inbox-change-email') {
        _leaveInbox('signup');
        /** @type {HTMLInputElement} */ (document.getElementById('m-su-email')).select();
      }

      if (action === 'm-inbox-signin') {
        _leaveInbox('signin');
        /** @type {HTMLInputElement} */ (document.getElementById('m-si-email')).value = _inboxEmail;
        /** @type {HTMLElement} */ (document.getElementById('m-si-password')).focus();
      }

      if (action === 'm-enter-demo-mode') {
        e.preventDefault();
        // Same steps as login.html's Try Demo Mode; this page boots into it.
        if (startDemoMode({ confirm: true })) location.reload();
      }
    });

    // Sign In form
    var signInForm = document.getElementById('m-form-signin');
    if (signInForm) {
      signInForm.addEventListener('submit', function (e) {
        e.preventDefault();
        _handleSignIn();
      });
    }

    // Sign Up form
    var signUpForm = document.getElementById('m-form-signup');
    if (signUpForm) {
      signUpForm.addEventListener('submit', function (e) {
        e.preventDefault();
        _handleSignUp();
      });
    }
  }

  function _authShowTab(/** @type {string} */ tab) {
    var isSignIn = tab === 'signin';
    /** @type {HTMLElement} */ (document.getElementById('m-form-signin')).hidden = !isSignIn;
    /** @type {HTMLElement} */ (document.getElementById('m-form-signup')).hidden = isSignIn;
    document.querySelectorAll('.m-auth-tabs .m-seg-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-tab') === tab;
      btn.classList.toggle('m-seg-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    _authClearMessages();
  }

  /* Check Your Inbox, after Create Account or a sign-in refused because the
   * address isn't confirmed yet. The steps live in shared/sign-in.js. */
  /** @type {(() => void) | null} */
  var _stopInbox = null;
  var _inboxEmail = '';

  function _setAuthFormsHidden(/** @type {boolean} */ hidden) {
    /** @type {HTMLElement} */ (document.querySelector('.m-auth-tabs')).hidden = hidden;
    /** @type {HTMLElement} */ (document.querySelector('.m-auth-google')).hidden = hidden;
    /** @type {HTMLElement} */ (document.querySelector('.m-auth-demo')).hidden = hidden;
    if (hidden) {
      /** @type {HTMLElement} */ (document.getElementById('m-form-signin')).hidden = true;
      /** @type {HTMLElement} */ (document.getElementById('m-form-signup')).hidden = true;
    }
  }

  function _showInbox(/** @type {string} */ email, /** @type {boolean} */ justSent) {
    _inboxEmail = email;
    _setAuthFormsHidden(true);
    /** @type {HTMLElement} */ (document.getElementById('m-panel-inbox')).hidden = false;
    if (_stopInbox) _stopInbox();
    _stopInbox = startCheckInbox({
      email: email,
      justSent: justSent,
      emailEl: /** @type {HTMLElement} */ (document.getElementById('m-inbox-email')),
      resendBtn: /** @type {HTMLButtonElement} */ (document.getElementById('m-inbox-resend')),
      showSuccess: _authSuccess,
      showError: _authError,
      clearMessages: _authClearMessages,
      onSignedIn: _enterApp,
    });
    /** @type {HTMLElement} */ (document.getElementById('m-inbox-title')).focus();
  }

  function _leaveInbox(/** @type {string} */ tab) {
    if (_stopInbox) _stopInbox();
    _stopInbox = null;
    /** @type {HTMLElement} */ (document.getElementById('m-panel-inbox')).hidden = true;
    _setAuthFormsHidden(false);
    _authShowTab(tab);
  }

  /* Into the app once signed in. An account set to be deleted asks Restore
   * Account first, as on login.html. Returns false if the teacher stays out. */
  async function _enterApp(/** @type {any} */ user) {
    var goOn = await promptRestoreAccount(user, _authSuccess);
    if (!goOn) return false;
    if (_stopInbox) _stopInbox();
    _stopInbox = null;
    _hideAuth();
    _resetHistory();
    await _bootApp();
    return true;
  }

  /* Continue with Google leaves for Google and comes back to
   * login.html?signin=google, which signs the teacher in and opens this app
   * again on a phone. */
  async function _handleGoogle(/** @type {HTMLButtonElement | HTMLInputElement} */ btn) {
    _authClearMessages();
    var label = /** @type {HTMLElement} */ (btn.querySelector('span'));
    btn.disabled = true;
    label.textContent = 'Opening Google…';
    try {
      await signInWithGoogle();
    } catch (err) {
      btn.disabled = false;
      label.textContent = 'Continue with Google';
      _authError(
        /** @type {string} */ (
          (err && /** @type {Error} */ (err).message) || "Couldn't open Google sign-in. Please try again."
        ),
      );
    }
  }

  async function _handleSignIn() {
    _authClearMessages();
    var btn = /** @type {HTMLInputElement} */ (document.getElementById('m-si-submit'));
    var email = /** @type {{ value?: string }} */ (document.getElementById('m-si-email') || {}).value || '';
    var password = /** @type {{ value?: string }} */ (document.getElementById('m-si-password') || {}).value || '';
    if (!email.trim() || !password) {
      _authError('Please enter email and password.');
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      var result = await signIn(email.trim(), password);
      if (!(await _enterApp(result && result.user))) {
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Sign In';
      if (isEmailNotConfirmed(/** @type {{ code?: string, message?: string }} */ (err))) {
        _showInbox(email.trim(), false);
        _authError("Your email isn't confirmed yet. Open the link we sent, or send a new one.");
        return;
      }
      _authError(/** @type {Error} */ (err).message || 'Sign in failed. Please try again.');
    }
  }

  async function _handleSignUp() {
    _authClearMessages();
    var password = /** @type {{ value?: string }} */ (document.getElementById('m-su-password') || {}).value || '';
    var confirm = /** @type {{ value?: string }} */ (document.getElementById('m-su-confirm') || {}).value || '';
    if (password !== confirm) {
      _authError('Passwords do not match.');
      return;
    }
    var btn = /** @type {HTMLInputElement} */ (document.getElementById('m-su-submit'));
    btn.disabled = true;
    btn.textContent = 'Creating account...';
    try {
      var name = /** @type {{ value?: string }} */ (document.getElementById('m-su-name') || {}).value || '';
      var email = /** @type {{ value?: string }} */ (document.getElementById('m-su-email') || {}).value || '';
      email = email.trim();
      var data = await signUp(email, password, name.trim());
      var outcome = signUpOutcome(data);
      btn.disabled = false;
      btn.textContent = 'Create Account';
      if (outcome === 'signed-in') {
        await _enterApp(data.user);
        return;
      }
      if (outcome === 'exists') {
        _authShowTab('signin');
        /** @type {HTMLInputElement} */ (document.getElementById('m-si-email')).value = email;
        /** @type {HTMLElement} */ (document.getElementById('m-si-password')).focus();
        _authError('You already have an account with this email. Sign in below.');
        return;
      }
      /** @type {HTMLInputElement} */ (document.getElementById('m-su-password')).value = '';
      /** @type {HTMLInputElement} */ (document.getElementById('m-su-confirm')).value = '';
      _showInbox(email, true);
    } catch (err) {
      _authError(/** @type {Error} */ (err).message || 'Sign up failed. Please try again.');
      btn.disabled = false;
      btn.textContent = 'Create Account';
    }
  }

  async function _handleForgot() {
    _authClearMessages();
    var email = /** @type {{ value?: string }} */ (document.getElementById('m-si-email') || {}).value || '';
    if (!email.trim()) {
      _authError('Enter your email address first, then tap "Forgot password?"');
      return;
    }
    try {
      var sb =
        /** @type {{ auth: { resetPasswordForEmail(email: string, opts: unknown): Promise<{ error?: unknown }> } }} */ (
          /** @type {unknown} */ (getSupabase())
        );
      var result = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: resetPasswordRedirect() });
      if (result.error) throw result.error;
      _authSuccess('Password reset email sent. Check your inbox.');
    } catch (err) {
      _authError(/** @type {Error} */ (err).message || 'Could not send reset email.');
    }
  }

  /* ── Tab switching ──────────────────────────────────────────── */
  function _switchTab(/** @type {string} */ tab) {
    if (tab === _activeTab) return;
    MGradeLook.flush(); // a return held for Undo goes now
    var slide = MTabSlide.take(_activeTab, tab); // the page leaving, before the new tab is drawn
    _tabState[_activeTab] = _captureTabState();
    _activeTab = tab;
    _gradeReturnSid = null;
    MTabBar.remember(tab);
    MTabBar.paint(tab);
    _renderTab(tab);
    _restoreTabState(_tabState[tab]);
    _tabState[tab] = null;
    MTabSlide.play(slide); // the page slides the way the tab lies in the bar (tab-slide.js)
  }

  // The active tab, drawn again from the data, in the same place.
  function _rerenderActiveTab() {
    var state = _captureTabState();
    _renderTab(_activeTab);
    _restoreTabState(state);
  }

  /* ── Tab state: each tab stays where it was left ──────────── */
  function _captureTabState() {
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    var screens = stack ? stack.querySelectorAll('.m-screen') : [];
    if (!screens.length) return null;
    var state = {
      keep: MScreenKeep.capture(screens[0]),
      cardIndex: _activeTab === 'students' && MStudents.getCardIndex ? MStudents.getCardIndex() : 0,
      gradeReturnSid: _gradeReturnSid,
      pushed: /** @type {PhonePushedScreen[]} */ ([]),
    };
    for (var i = 1; i < screens.length; i++) {
      var raw = screens[i].getAttribute('data-restore');
      if (!raw) continue;
      state.pushed.push({ desc: JSON.parse(raw), keep: /** @type {any} */ (MScreenKeep.capture(screens[i])) });
    }
    return state;
  }

  function _restoreTabState(/** @type {PhoneTabState | null | undefined} */ state) {
    if (!state) return;
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    var root = stack.querySelector('.m-screen');
    if (!root) return;
    if (state.cardIndex && MStudents.goToCard) MStudents.goToCard(state.cardIndex);
    MScreenKeep.restore(root, /** @type {any} */ (state.keep));
    state.pushed.forEach(_restorePushed);
    _gradeReturnSid = state.gradeReturnSid;
  }

  // A screen that was open on this tab, put back without the slide.
  function _restorePushed(/** @type {PhonePushedScreen} */ p) {
    var desc = p.desc;
    var html;
    if (desc.kind === 'detail') html = MStudents.renderDetail(_cid, /** @type {string} */ (desc.sid));
    else if (desc.kind === 'swiper')
      html = MGrade.renderSwiper(_cid, /** @type {string} */ (desc.aid), {
        only: desc.only,
        pinned: /** @type {any} */ (p.keep && p.keep.grade ? p.keep.grade.ids : null), // the students it had (screen-keep.js)
        ids: desc.ids,
        student: desc.student,
        aids: desc.aids,
        kinds: desc.kinds,
      });
    else if (desc.kind === 'sweep') html = MSweep.render(_cid, { keep: true });
    if (!html) return;
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    var below = /** @type {HTMLElement | null} */ (stack.querySelector('.m-screen:last-child'));
    var tmp = document.createElement('div');
    // html-safe: html is MStudents.renderDetail, MGrade.renderSwiper or MSweep.render, each checked to escape its text.
    tmp.innerHTML = html;
    var screen = /** @type {HTMLElement} */ (tmp.firstElementChild);
    screen.classList.remove('m-screen-hidden');
    screen.setAttribute('data-restore', JSON.stringify(desc));
    stack.appendChild(screen);
    if (below) below.style.display = 'none';
    _navStacks[_activeTab].push('detail');
    var navBar = screen.querySelector('.m-nav-bar');
    if (navBar) MC.setupScrollTitle(screen, navBar.id);
    if (desc.kind === 'swiper') MGrade.setupSwiper(_cid, /** @type {string} */ (desc.aid));
    MScreenKeep.restore(screen, /** @type {any} */ (p.keep));
  }

  /* ── Demo Mode pill ─────────────────────────────────────────
     In Demo Mode each tab's top bar (MC.tabBar) shows the amber Demo pill at
     its left. A tap opens a sheet with the same items as the desktop panel. */
  var DEMO_SECONDARY_STYLE = 'background:var(--surface-2);color:var(--text);border:none';

  function _demoSheetHtml() {
    return '<div class="m-demo-sheet" role="dialog" aria-labelledby="m-demo-title">' + _demoSheetInnerHtml() + '</div>';
  }

  // signOut stopped because changes have not reached the server: say so,
  // in the sheet, with Leave Demo Mode (deletes them) and Cancel.
  function _demoUnsentConfirmHtml(/** @type {number} */ n, /** @type {string} */ href) {
    return (
      '<h2 class="m-demo-title" id="m-demo-title">Unsent Changes</h2>' +
      '<p class="m-demo-text">' +
      MC.esc(window.leaveDemoUnsentText(n)) +
      '</p>' +
      '<button class="m-btn-primary m-demo-reset-confirm" data-action="m-demo-leave-confirm" data-href="' +
      MC.esc(href) +
      '">Leave Demo Mode</button>' +
      '<button class="m-btn-primary" style="' +
      DEMO_SECONDARY_STYLE +
      ';margin-top:8px" data-action="m-demo-reset-cancel">Cancel</button>'
    );
  }

  function _demoResetConfirmHtml() {
    return (
      '<h2 class="m-demo-title" id="m-demo-title">Reset Demo Data</h2>' +
      '<p class="m-demo-text">All classes are deleted and the sample Science 8 class is restored. This cannot be undone.</p>' +
      '<button class="m-btn-primary m-demo-reset-confirm" data-action="m-demo-reset-confirm">Reset</button>' +
      '<button class="m-btn-primary" style="' +
      DEMO_SECONDARY_STYLE +
      ';margin-top:8px" data-action="m-demo-reset-cancel">Cancel</button>'
    );
  }

  function _demoSheetInnerHtml() {
    var secondary = DEMO_SECONDARY_STYLE;
    return (
      '<h2 class="m-demo-title" id="m-demo-title">Demo Mode</h2>' +
      '<p class="m-demo-text">A sample Science 8 class. Nothing is saved to an account.</p>' +
      '<button class="m-btn-primary" data-action="m-demo-signup">Create an Account</button>' +
      '<button class="m-btn-primary" style="' +
      secondary +
      ';margin-top:8px" data-action="m-demo-signin">Sign In</button>' +
      '<div class="m-demo-rule"></div>' +
      '<button class="m-demo-reset" data-action="m-demo-reset">Reset Demo Data</button>'
    );
  }

  function _renderTab(/** @type {string} */ tab) {
    // Clean up previous tab's resources
    if (MStudents.destroyCardStack) MStudents.destroyCardStack();
    // The Grade tab's red count follows the class's work waiting (S7-F4).
    if (window.MGradePhotos) MGradePhotos.syncTabBadge(_cid);

    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    stack.innerHTML = '';
    _navStacks[tab] = [];

    /** @type {any} */ // as it was while the tabs' files were globals; set by the tab below
    var html;
    const unavailable = !!_classUnavailable[_cid]; // no saved copy and the load failed: no tab draws the class
    if (unavailable) {
      html = classStateScreen(_cid, MC.tabBar(_cid, { id: 'class-state' }));
    } else if (tab === 'students') {
      html = MStudents.renderList(_cid);
    } else if (tab === 'observe') {
      html = MObserve.renderFeed(_cid);
    } else if (tab === 'grade') {
      html = MGrade.renderPicker(_cid);
    }
    if (window.MBulletins) html = MBulletins.tab(tab, _cid, html); // the fourth tab (B1f), behind its build flag
    // html-safe: html is MStudents.renderList, MObserve.renderFeed, MGrade.renderPicker, MBulletins.render or classStateScreen, each checked to escape its text.
    stack.innerHTML = html;
    _navStacks[tab].push(tab);

    // The saved filters (renderPicker draws every cell; filterAssessments hides those that don't match).
    if (tab === 'grade' && !unavailable) /** @type {any} */ (MGrade).filterAssessments(_cid);

    // Setup scroll → large title collapse
    var screen = stack.querySelector('.m-screen');
    if (screen) {
      var navBarId = screen.querySelector('.m-nav-bar')
        ? /** @type {HTMLElement} */ (screen.querySelector('.m-nav-bar')).id
        : null;
      if (navBarId) MC.setupScrollTitle(/** @type {HTMLElement} */ (screen), navBarId);
    }

    // Initialize card stack for students tab
    if (tab === 'students' && !unavailable && MStudents.initCardStack) {
      MStudents.initCardStack(_cid);
    }
    // The sync light is drawn fresh with each render; show the current state.
    if (typeof _updateSyncIndicator === 'function') _updateSyncIndicator();
  }

  // The top bar's class list, or Open Class on a photo warning.
  function _switchClass(/** @type {string | null} */ newCid) {
    if (!newCid || newCid === _cid) return;
    MGradeLook.flush(); // a return held for Undo goes now
    _cid = newCid;
    // Screens left open on each tab belong to the old class.
    _tabState = { students: null, observe: null, grade: null };
    _gradeReturnSid = null;
    document.body.setAttribute('aria-busy', 'true');
    var settle = function (/** @type {boolean} */ switched) {
      document.body.removeAttribute('aria-busy');
      if (switched) MC.dismissSheet(); // failed: the sheet stays
      _renderTab(_activeTab);
    };
    switchActiveCourse(newCid).then(
      function (current) {
        if (current) settle(true);
      },
      function () {
        settle(false);
      },
    );
  }

  /* ── Push/pop screens ───────────────────────────────────────── */
  // `restore` says how to draw the screen again when its tab is reopened.
  /**
   * @param {string} html
   * @param {PhoneScreenDesc} [restore]
   */
  function _pushScreen(html, restore) {
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    var current = /** @type {HTMLElement} */ (stack.querySelector('.m-screen:last-child'));

    // Insert new screen
    var tmp = document.createElement('div');
    // html-safe: every caller passes MGrade.renderSwiper, MStudents.renderDetail or MSweep.render, each checked to escape its text.
    tmp.innerHTML = html;
    var newScreen = /** @type {HTMLElement} */ (tmp.firstElementChild);
    if (restore) newScreen.setAttribute('data-restore', JSON.stringify(restore));
    newScreen.classList.add('m-push-enter');
    stack.appendChild(newScreen);
    // A student's profile measures its long answers.
    if (window.MStudentDetail) MStudentDetail.opened(newScreen);
    // A pushed screen with its own sync dot shows the current state.
    if (typeof _updateSyncIndicator === 'function') _updateSyncIndicator();

    _navStacks[_activeTab].push('detail');
    history.pushState({ m: _navStacks[_activeTab].length - 1 }, '');

    // Animate
    requestAnimationFrame(function () {
      if (current) current.classList.add('m-push-exit-active');
      newScreen.classList.remove('m-push-enter', 'm-screen-hidden');
      newScreen.classList.add('m-push-enter-active');

      setTimeout(function () {
        if (current) {
          current.classList.remove('m-push-exit-active');
          // Unless the new screen is already on its way back out.
          if (newScreen.parentNode && !_swipeActive) current.style.display = 'none';
        }
        newScreen.classList.remove('m-push-enter-active');

        // Setup scroll for new screen
        var navBar = newScreen.querySelector('.m-nav-bar');
        if (navBar) MC.setupScrollTitle(newScreen, navBar.id);
      }, 240);
    });
  }

  // `fromHistory`: the browser's own back already removed the entry.
  /**
   * @param {boolean} [fromHistory]
   */
  function _popScreen(fromHistory) {
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    var screens = stack.querySelectorAll('.m-screen');
    if (screens.length < 2) return;

    var top = /** @type {HTMLElement} */ (screens[screens.length - 1]);
    var below = /** @type {HTMLElement} */ (screens[screens.length - 2]);
    if (top.id === 'm-screen-grade-swiper') MGradeLook.flush(); // a return held for Undo goes now
    if (_gradeReturnSid && top.id === 'm-screen-grade-swiper') {
      _returnToStudent(_gradeReturnSid, top);
      return;
    }

    _refreshUnder(below);
    below.style.display = '';
    below.classList.add('m-pop-enter');
    top.classList.add('m-pop-exit-active');

    requestAnimationFrame(function () {
      below.classList.remove('m-pop-enter');
      below.classList.add('m-pop-enter-active');
      setTimeout(function () {
        _finishPop(top, below, fromHistory);
      }, 240);
    });
  }

  /* The Grade tab's list, about to show again from under a grading screen:
     its To Return list and count follow what was graded or returned there
     (S1-F3). Nothing is drawn in a class that holds no grades. */
  function _refreshUnder(/** @type {HTMLElement | null} */ below) {
    if (below && below.id === 'm-screen-grade-picker') MGrade.refreshToReturn(_cid);
  }

  function _finishPop(
    /** @type {HTMLElement} */ top,
    /** @type {HTMLElement} */ below,
    /** @type {boolean | undefined} */ fromHistory,
  ) {
    top.remove();
    below.classList.remove('m-pop-enter-active');
    _navStacks[_activeTab].pop();
    if (top.id === 'm-screen-obs-sweep') MSweep.close();
    // Drop the screen's history entry too, when it has one (a screen put back by a tab switch has none).
    if (!fromHistory && history.state && history.state.m > 0) {
      _ignorePop = true;
      history.back();
    }
  }

  /* Back from a grading screen that a student page's Grade button opened:
     that student's page again, on the Students tab, with the usual slide. */
  function _returnToStudent(/** @type {string} */ sid, /** @type {HTMLElement} */ top) {
    // The grading screen leaves the Grade tab for good.
    top.removeAttribute('data-restore');
    /** @type {Node} */ (top.parentNode).removeChild(top);
    _switchTab('students');
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    // The tab switch usually puts the student's page back itself.
    var screen = /** @type {HTMLElement} */ (stack.querySelector('.m-screen:last-child'));
    if (!(
      screen &&
      screen.id === 'm-screen-student-detail' &&
      screen.getAttribute('data-restore') === JSON.stringify({ kind: 'detail', sid: sid })
    )) {
      var list = screen;
      var tmp = document.createElement('div');
      tmp.innerHTML = MStudents.renderDetail(_cid, sid);
      screen = /** @type {HTMLElement} */ (tmp.firstElementChild);
      screen.classList.remove('m-screen-hidden');
      screen.setAttribute('data-restore', JSON.stringify({ kind: 'detail', sid: sid }));
      stack.appendChild(screen);
      if (window.MStudentDetail) MStudentDetail.opened(screen);
      if (list) list.style.display = 'none';
      _navStacks[_activeTab].push('detail');
      var navBar = screen.querySelector('.m-nav-bar');
      if (navBar) MC.setupScrollTitle(screen, navBar.id);
    }

    stack.appendChild(top);
    screen.classList.add('m-pop-enter');
    top.classList.add('m-pop-exit-active');
    requestAnimationFrame(function () {
      screen.classList.remove('m-pop-enter');
      screen.classList.add('m-pop-enter-active');
      setTimeout(function () {
        top.remove();
        screen.classList.remove('m-pop-enter-active');
      }, 240);
    });
  }

  /* ── Swipe back from the left edge ───────────────────────────
     A drag from the left edge pulls the top screen aside, the screen under
     it following; past a third of the width, or a quick flick, it goes back. */
  function _bindEdgeSwipe() {
    var stack = /** @type {HTMLElement} */ (document.getElementById('m-nav-stack'));
    var EDGE = 28;
    /** @type {HTMLElement | null} */
    var top = null;
    /** @type {HTMLElement | null} */
    var below = null;
    var startX = 0;
    var startY = 0;
    var startT = 0;
    var dx = 0;
    var width = 0;
    var decided = false;
    var active = false;
    stack.addEventListener(
      'touchstart',
      function (e) {
        top = null;
        off();
        var screens = stack.querySelectorAll('.m-screen');
        if (screens.length < 2) return;
        if (!(/** @type {HTMLElement} */ (document.getElementById('m-sheet-backdrop')).classList.contains('u-hidden')))
          return;
        var t = e.touches[0];
        if (t.clientX > EDGE) return;
        var candidate = screens[screens.length - 1];
        // Back from this screen goes somewhere else; the plain pop handles it.
        if (_gradeReturnSid && candidate.id === 'm-screen-grade-swiper') return;
        top = /** @type {HTMLElement} */ (candidate);
        below = /** @type {HTMLElement} */ (screens[screens.length - 2]);
        startX = t.clientX;
        startY = t.clientY;
        startT = Date.now();
        dx = 0;
        width = stack.clientWidth;
        decided = false;
        active = false;
        // Only a swipe that starts at the edge listens to the moves.
        stack.addEventListener('touchmove', move, { passive: false });
      },
      { passive: true },
    );
    var off = function () {
      stack.removeEventListener('touchmove', move);
    };
    stack.addEventListener('touchcancel', off, { passive: true });

    function move(/** @type {TouchEvent} */ e) {
      if (!top) return;
      var t = e.touches[0];
      dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if (!decided) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        decided = true;
        if (dx <= 0 || Math.abs(dy) > dx) {
          top = null;
          return off();
        }
        active = true;
        _swipeActive = true;
        _refreshUnder(below);
        /** @type {HTMLElement} */ (below).style.display = '';
        /** @type {HTMLElement} */ (top).classList.add('m-swipe-back');
        /** @type {HTMLElement} */ (below).classList.add('m-swipe-back');
      }
      e.preventDefault();
      var x = Math.max(0, dx);
      /** @type {HTMLElement} */ (top).style.transform = 'translateX(' + x + 'px)';
      /** @type {HTMLElement} */ (below).style.transform = 'translateX(' + -0.3 * (width - x) + 'px)';
      /** @type {HTMLElement} */ (below).style.setProperty('--m-dim', String(0.12 * (1 - x / width)));
    }
    stack.addEventListener(
      'touchend',
      function () {
        off();
        if (!top || !active) {
          top = null;
          return;
        }
        var t = top;
        var b = /** @type {HTMLElement} */ (below);
        top = null;
        _swipeActive = false;
        var velocity = dx / Math.max(Date.now() - startT, 1);
        var goBack = dx > width / 3 || velocity > 0.4;
        t.classList.remove('m-swipe-back');
        b.classList.remove('m-swipe-back');
        t.style.transform = '';
        b.style.removeProperty('--m-dim');
        if (goBack) {
          b.style.transform = '';
          t.classList.add('m-pop-exit-active');
          b.classList.add('m-pop-enter-active');
          setTimeout(function () {
            _finishPop(t, b, false);
          }, 240);
        } else {
          t.classList.add('m-swipe-settle');
          b.classList.add('m-swipe-settle');
          b.style.transform = 'translateX(-30%)';
          setTimeout(function () {
            t.classList.remove('m-swipe-settle');
            b.classList.remove('m-swipe-settle');
            b.style.transform = '';
            b.style.display = 'none';
          }, 260);
        }
      },
      { passive: true },
    );
  }

  /* Grade on a student page: the newest assessment's grading screen on the
     Grade tab, at that student's card; a row names its own assessment
     (wantAid). Back returns to the page. */
  /* `oneStudent` (Grade on a To Grade row, Save and Grade): the grader on
     that student's work only, a tab for each piece (S7-F4). */
  function _openWorkWall(/** @type {string} */ cid, /** @type {string} */ aid) {
    if (!window.WorkWall) return false;
    return WorkWall.open(cid, aid, {
      onGrade: function (/** @type {string} */ sid, /** @type {string[]} */ ids) {
        // The wall answers for the class it was opened on, while it still shows.
        if (_cid !== cid || !WorkWall.isOpen()) return;
        WorkWall.close(true);
        _gradeInOrder(aid, sid, ids);
      },
    });
  }

  // The grader on `ids`, in that order, at `sid`, from the Grade tab's list.
  function _gradeInOrder(/** @type {string} */ aid, /** @type {string} */ sid, /** @type {string[]} */ ids) {
    var html = MGrade.renderSwiper(_cid, aid, { ids: ids });
    _pushScreen(html, { kind: 'swiper', aid: aid, ids: ids.slice() });
    MGrade.setupSwiper(_cid, aid);
    var idx = MGrade.studentCardIndex(_cid, aid, sid);
    if (idx > 0) MGrade.jumpToStudent(idx, true);
  }

  /**
   * @param {string} gradeSid
   * @param {string} [wantAid]
   * @param {boolean} [oneStudent]
   */
  function _openGraderAt(gradeSid, wantAid, oneStudent) {
    var newest = wantAid
      ? getAssignedAssessments(_cid).find(function (/** @type {FvAssessment} */ a) {
          return a.id === wantAid;
        })
      : getAssignedAssessments(_cid)
          .slice()
          .sort(function (/** @type {FvAssessment} */ a, /** @type {FvAssessment} */ b) {
            return (b.date || '').localeCompare(a.date || '') || samePieceDateOrder(_cid, b.id, a.id);
          })[0];
    // The Grade tab opens on its list: a grading screen left there would share this one's ids.
    _tabState.grade = null;
    _switchTab('grade');
    if (!newest) return;
    _gradeReturnSid = gradeSid;
    var html = MGrade.renderSwiper(_cid, newest.id, /** @type {any} */ (oneStudent ? { student: gradeSid } : null));
    var work = oneStudent && MGrade.studentWork ? MGrade.studentWork() : null;
    _pushScreen(
      html,
      work
        ? { kind: 'swiper', aid: newest.id, student: work.sid, aids: work.aids, kinds: work.kinds }
        : { kind: 'swiper', aid: newest.id },
    );
    // On group work the student's group card.
    var gradeIdx = MGrade.studentCardIndex(_cid, newest.id, gradeSid);
    MGrade.setupSwiper(_cid, newest.id);
    if (gradeIdx > 0) MGrade.jumpToStudent(gradeIdx, true);
  }

  /* ── Event delegation ───────────────────────────────────────── */
  function _bindEvents() {
    document.addEventListener('click', function (e) {
      var target = /** @type {HTMLInputElement | null} */ (
        /** @type {HTMLElement} */ (e.target).closest('[data-action]')
      );
      if (!target) return;
      var action = /** @type {string} */ (target.getAttribute('data-action'));

      // Tab bar
      if (action === 'm-tab') {
        // Handled by tab-item click below
        return;
      }

      // Navigation
      if (action === 'm-back') {
        _popScreen();
        return;
      }

      // Grade on a student page: the newest assessment's grading screen on
      // the Grade tab, at that student's card. Back returns to the page.
      if (action === 'm-assess-grade') {
        _openGraderAt(
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {string} */ (target.getAttribute('data-aid')),
          target.getAttribute('data-only') === 'student',
        );
        return;
      }
      // A tab on the grader on one student's work: that piece, in place.
      if (action === 'm-grade-student-piece') {
        MGrade.showStudentPiece(_cid, /** @type {string} */ (target.getAttribute('data-aid')));
        return;
      }

      // Add Work (S7-F3): from a not-in card, the students with nothing in;
      // from a student's To Grade list, that student, then the grader.
      if (action === 'm-add-work') {
        // From the row menu: its sheet goes first.
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        MAddWork.open(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          {
            then: target.getAttribute('data-then') === 'grade' ? 'grade' : 'next',
          },
        );
        return;
      }

      if (action === 'm-split-scan') {
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        MSplitScan.open(_cid, /** @type {string} */ (target.getAttribute('data-aid')));
        return;
      }

      if (action === 'm-sync-dot') return MC.showSyncTip(target); // the dot's words; red tries again
      // ⋯: the Settings sheet (Help, sign out, switch to desktop)
      if (action === 'm-settings') {
        // getLastSyncedAt() is an ISO string (data.js). Calling .toISOString()
        // on it threw, so the gear did nothing after the first sync.
        var lastSyncedAt = /** @type {string | Date | null} */ (window.GB ? window.GB.getLastSyncedAt() : null);
        if (lastSyncedAt instanceof Date) lastSyncedAt = lastSyncedAt.toISOString();
        MC.presentSheet(
          MSettingsSheet.html({ name: _userName, email: _userEmail, syncedAt: lastSyncedAt, version: APP_VERSION }),
        );
        return;
      }
      // The class name in the top bar: the teacher's classes, the open one ticked.
      if (action === 'm-class-switch') {
        var classes = getPickerCourses(_cid);
        MC.presentSheet(
          '<div class="m-class-sheet" role="group" aria-label="Choose a Class">' +
            '<h2 class="m-class-sheet-title">Choose a Class</h2>' +
            classes
              .map(function (/** @type {FvCourse} */ c) {
                var open = c.id === _cid;
                return (
                  '<button type="button" class="m-class-row" data-action="m-class-pick" data-cid="' +
                  MC.esc(c.id) +
                  '"' +
                  (open ? ' aria-current="true"' : '') +
                  '><span class="m-class-row-name">' +
                  MC.esc(c.name) +
                  '</span>' +
                  (open
                    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
                    : '') +
                  '</button>'
                );
              })
              .join('') +
            '</div>',
        );
        return;
      }
      if (action === 'm-class-pick') {
        var picked = target.getAttribute('data-cid');
        if (picked === _cid) MC.dismissSheet();
        else _switchClass(picked);
        return;
      }
      // Open Class on a photo warning (shared/photo-expiry.js): opening it keeps the photos.
      if (action === 'm-photo-expiry-open') return _switchClass(target.getAttribute('data-cid'));

      if (action === 'm-demo-menu') {
        MC.presentSheet(_demoSheetHtml());
        return;
      }
      // Create an Account and Sign In leave Demo Mode first: a teacher who
      // entered it while signed in is signed out (shared/data.js).
      if (action === 'm-demo-signup' || action === 'm-demo-signin') {
        var demoHref = action === 'm-demo-signup' ? '/login.html#signup' : '/login.html';
        var leaveSheet = target.closest('.m-demo-sheet');
        window.leaveDemoMode(demoHref).then(function (res) {
          if (!res || !res.unsent || !leaveSheet) return;
          // html-safe: _demoUnsentConfirmHtml escapes the href and builds the rest from fixed text and a count.
          leaveSheet.innerHTML = _demoUnsentConfirmHtml(res.unsent, demoHref);
        });
        return;
      }
      if (action === 'm-demo-leave-confirm') {
        MC.dismissSheet();
        window.leaveDemoMode(/** @type {string} */ (target.getAttribute('data-href')), { force: true });
        return;
      }
      // Reset Demo Data asks first, inside the sheet, as the desktop's
      // confirm does; Reset runs it and reloads the sample class.
      if (action === 'm-demo-reset') {
        var demoSheet = target.closest('.m-demo-sheet');
        // html-safe: _demoResetConfirmHtml is fixed markup.
        if (demoSheet) demoSheet.innerHTML = _demoResetConfirmHtml();
        return;
      }
      if (action === 'm-demo-reset-cancel') {
        var cancelSheet = target.closest('.m-demo-sheet');
        // html-safe: _demoSheetInnerHtml is fixed markup.
        if (cancelSheet) cancelSheet.innerHTML = _demoSheetInnerHtml();
        return;
      }
      if (action === 'm-demo-reset-confirm') {
        MC.dismissSheet();
        if (typeof resetDemoData === 'function') {
          resetDemoData()
            .then(function () {
              // Photos added in Demo Mode are kept on the device in the photo
              // queue, not in the class data: delete them too. Demo Mode only
              // (resetDemoData does nothing outside it), and entering Demo Mode
              // already erased this device's unsent work.
              var q = window.PhotoQueue;
              if (typeof isDemoMode === 'function' && isDemoMode() && q && typeof q.wipe === 'function') {
                return q.wipe();
              }
            })
            .then(function () {
              window.location.reload();
            });
        }
        return;
      }

      if (action === 'm-switch-desktop') {
        localStorage.setItem('td-mobile-pref', 'desktop');
        window.location.href = '/dashboard';
        return;
      }

      if (action === 'm-sign-out') {
        MC.dismissSheet();
        if (typeof signOut === 'function') {
          signOut().then(function (res) {
            if (!res || !res.unsent) return;
            var msg =
              res.unsent === 1
                ? '1 change hasn’t reached the server yet. If you sign out now, it will be lost. Sign out anyway?'
                : res.unsent +
                  ' changes haven’t reached the server yet. If you sign out now, they will be lost. Sign out anyway?';
            if (window.confirm(msg)) signOut({ force: true });
          });
        } else window.location.href = '/login.html';
        return;
      }

      if (action === 'm-dismiss-sheet') {
        MC.dismissSheet();
        return;
      }

      // ── Students tab ──
      if (action === 'm-all-students') {
        MStudents.showAllStudents();
        return;
      }

      if (action === 'm-jump-student') {
        MStudents.jumpToStudent(/** @type {string} */ (target.getAttribute('data-sid')));
        return;
      }

      if (action === 'm-sort') {
        MStudents.showSortSheet();
        return;
      }

      if (action === 'm-set-sort') {
        var sortMode = target.getAttribute('data-mode');
        if (sortMode) MStudents.setSortMode(sortMode);
        return;
      }

      if (action === 'm-student-detail') {
        var sid = /** @type {string} */ (target.getAttribute('data-sid'));
        var html = MStudents.renderDetail(_cid, sid);
        _pushScreen(html, { kind: 'detail', sid: sid });
        return;
      }

      if (action === 'm-toggle-section') {
        var card = target.closest('.m-section-card');
        if (card) {
          card.classList.toggle('m-expanded');
          card.setAttribute(
            'aria-expanded',
            /** @type {string} */ (/** @type {unknown} */ (card.classList.contains('m-expanded'))),
          );
        }
        return;
      }

      // ── Observations tab ──
      if (action === 'm-obs-new') {
        MObserve.resetSheetState();
        MObserve.presentNewObsSheet(_cid);
        return;
      }

      if (action === 'm-sweep-start') {
        _pushScreen(MSweep.render(_cid), { kind: 'sweep' });
        return;
      }

      if (action === 'm-sweep-done') {
        _popScreen();
        return;
      }

      if (action.indexOf('m-sweep-') === 0) {
        MSweep.handleAction(action, target);
        return;
      }

      if (action === 'm-obs-quick-menu') {
        var qmSid = target.getAttribute('data-sid');
        MObserve.presentQuickMenu(_cid, /** @type {string} */ (qmSid));
        return;
      }

      if (action === 'm-obs-quick-post') {
        var qpSid = target.getAttribute('data-sid');
        var tmplKey = target.getAttribute('data-template');
        MObserve.quickPost(_cid, /** @type {string} */ (qpSid), /** @type {string} */ (tmplKey));
        return;
      }

      if (action === 'm-obs-quick-compose') {
        var qcSid = target.getAttribute('data-sid');
        MC.dismissSheet();
        setTimeout(function () {
          MObserve.resetSheetState();
          MObserve.presentNewObsSheet(_cid, qcSid);
        }, 400);
        return;
      }

      if (action === 'm-obs-edit') {
        var editObId = target.getAttribute('data-obid');
        var editSid = target.getAttribute('data-sid');
        if (editObId && editSid) MObserve.presentEditObsSheet(_cid, editSid, editObId);
        return;
      }

      if (action === 'm-obs-delete') {
        var obId = target.getAttribute('data-obid');
        var obSid = target.getAttribute('data-sid');
        // One with follow-ups asks first, in the sheet itself (holdDelete).
        var asks = obId && getObservationFollowUps(_cid, obId).length;
        if (target.closest('.m-sheet')) {
          if (!asks) MC.dismissSheet();
          MObserve.resetSheetState();
        }
        if (obId && obSid) MObserve.holdDelete(_cid, obSid, obId);
        return;
      }

      if (action === 'm-obs-filter') {
        var filter = target.getAttribute('data-filter');
        MObserve.applyFilter(_cid, /** @type {string} */ (filter));
        return;
      }

      if (action === 'm-obs-pick-student') {
        MObserve.toggleStudentPicker();
        return;
      }

      if (action === 'm-obs-select-student') {
        var stuId = target.getAttribute('data-sid');
        MObserve.selectStudent(/** @type {string} */ (stuId));
        return;
      }

      if (action === 'm-obs-remove-student') {
        e.stopPropagation();
        var rmId = target.getAttribute('data-sid');
        MObserve.selectStudent(/** @type {string} */ (rmId)); // toggle off
        return;
      }

      if (action === 'm-obs-sentiment') {
        MObserve.setSentiment(/** @type {string} */ (target.getAttribute('data-val')));
        return;
      }

      if (action === 'm-obs-context') {
        MObserve.setContext(/** @type {string} */ (target.getAttribute('data-val')));
        return;
      }

      if (action === 'm-obs-dim') {
        MObserve.toggleDim(/** @type {string} */ (target.getAttribute('data-val')));
        return;
      }

      if (action === 'm-obs-edit-cancel') {
        MC.dismissSheet();
        return;
      }

      if (action === 'm-obs-picker') {
        MObserve.openPicker(/** @type {string} */ (target.getAttribute('data-kind')));
        return;
      }

      if (action === 'm-obs-picker-back') {
        MObserve.closePicker();
        return;
      }

      if (action === 'm-obs-pick') {
        MObserve.pick(
          /** @type {string} */ (target.getAttribute('data-kind')),
          /** @type {string} */ (target.getAttribute('data-val')),
          target,
        );
        return;
      }

      if (action === 'm-obs-flag') {
        MObserve.flagFromSheet(_cid, /** @type {string} */ (target.getAttribute('data-sid')), target);
        return;
      }

      if (action === 'm-obs-flag-done') {
        MObserve.flagDone();
        return;
      }

      if (action === 'm-sheet-cancel') {
        MC.dismissSheet();
        return;
      }

      if (action === 'm-obs-save') {
        MObserve.saveObservation(_cid);
        return;
      }

      // ── Grade tab ──
      if (action === 'm-grade-seg') {
        MGrade.filterAssessments(_cid, target.getAttribute('data-val'));
        return;
      }

      if (action === 'm-grade-filter-open') {
        MGrade.openFilterSheet(_cid);
        return;
      }

      if (action === 'm-grade-filter-toggle') {
        var tBtn = /** @type {HTMLElement} */ (target.closest('[data-kind]'));
        MGrade.onFilterTogglePill(
          /** @type {any} */ (tBtn.getAttribute('data-kind')),
          /** @type {string} */ (tBtn.getAttribute('data-val')),
        );
        return;
      }

      if (action === 'm-grade-filter-seg') {
        var sBtn = /** @type {HTMLElement} */ (target.closest('[data-kind]'));
        MGrade.onFilterSegChange(
          /** @type {any} */ (sBtn.getAttribute('data-kind')),
          /** @type {string} */ (sBtn.getAttribute('data-val')),
        );
        return;
      }

      // Student work (S7): the row menu, the live filter's Done, the pages.
      if (action === 'm-grade-row-menu') {
        MGrade.openRowMenu(_cid, /** @type {string} */ (target.getAttribute('data-aid')), target);
        return;
      }
      // The row menu's Work Wall (S14): shared/work-wall.js over the Grade
      // tab. Grade in This Order closes it and opens the phone's grader on
      // the students the wall showed, in its order, at the one picked.
      if (action === 'm-work-wall') {
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        _openWorkWall(_cid, /** @type {string} */ (target.getAttribute('data-aid')));
        return;
      }
      if (action === 'm-grade-filter-done') {
        MGrade.doneFilterSheet();
        return;
      }
      if (action === 'm-work-full') {
        MGradePhotos.openFull(_cid, target);
        return;
      }
      if (action === 'm-work-unsubmit') {
        MGradePhotos.askUnsubmit(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          target,
        );
        return;
      }
      // Grade From Paper on a not-in card: Set Logan To, then a level.
      if (action === 'm-work-setto-menu') {
        MGrade.openSetTo(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
        );
        return;
      }
      if (action === 'm-work-setto') {
        MGrade.setToFromPaper(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          parseInt(/** @type {string} */ (target.getAttribute('data-level')), 10),
        );
        return;
      }
      // Mark Up a page (S9-F2), from the photos full screen.
      if (action === 'm-markup-open') {
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        MMarkUp.open(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          parseInt(/** @type {string} */ (target.getAttribute('data-page')), 10) || 0,
        );
        return;
      }
      if (action === 'm-work-top') {
        MGradePhotos.toTop(target);
        return;
      }

      if (action === 'm-grade-filter-clear') {
        MGrade.clearFilterSheet(_cid);
        return;
      }

      if (action === 'm-grade-assess') {
        var aid = /** @type {string} */ (
          /** @type {HTMLElement} */ (target.closest('[data-aid]')).getAttribute('data-aid')
        );
        // A To Grade row, or the row menu's Grade the N Waiting: only the
        // work waiting (S7-F2). The menu's sheet goes first.
        var waitingOnly = target.getAttribute('data-only') || null;
        if (!waitingOnly && target.classList.contains('m-tg-row') && MGrade.segment && MGrade.segment() === 'tograde')
          waitingOnly = 'tograde';
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        var swiperHTML = MGrade.renderSwiper(_cid, aid, { only: /** @type {any} */ (waitingOnly) });
        _pushScreen(
          swiperHTML,
          waitingOnly ? { kind: 'swiper', aid: aid, only: waitingOnly } : { kind: 'swiper', aid: aid },
        );
        // Wired at once, as when grading from a student: a score typed or an
        // avatar tapped while the screen slides in is not lost.
        MGrade.setupSwiper(_cid, aid);
        // A To Return row opens on the first draft (S1-F3).
        if (target.getAttribute('data-open') === 'draft') MGrade.jumpToFirstDraft(_cid, aid);
        return;
      }

      // Draft and Returned (S1-F3): Return and Next on the grading screen,
      // Return N on the To Return list, Return on a student card.
      if (action === 'm-grade-return-next') {
        MGrade.returnAndNext();
        return;
      }
      // Revisions (S11-F1): For Revision, its sheet's Return for Revision, Take Back.
      if (action === 'm-grade-revision') {
        MGrade.openRevisionSheet(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
        );
        return;
      }
      if (action === 'm-grade-revision-send') {
        MGrade.sendRevision(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {any} */ (target),
        );
        return;
      }
      if (action === 'm-grade-revision-takeback') {
        MGrade.takeBackRevision(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {string} */ (target.getAttribute('data-id')),
        );
        return;
      }
      if (action === 'm-grade-return-all') {
        MGrade.askReturnAll(_cid, /** @type {string} */ (target.getAttribute('data-aid')), target);
        return;
      }
      if (action === 'm-card-return') {
        MGrade.returnFromCard(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
          target,
          function () {
            MStudents.refreshCards();
            // The row is gone: the cards keep the focus.
            var cards = document.getElementById('m-student-card-stack');
            if (cards) cards.focus({ preventScroll: true });
          },
        );
        return;
      }

      if (action === 'm-grade-score') {
        var scoreBtn = /** @type {HTMLElement} */ (target.closest('[data-score]'));
        var score = parseInt(/** @type {string} */ (scoreBtn.getAttribute('data-score')));
        var sSid = scoreBtn.getAttribute('data-sid');
        var sAid = scoreBtn.getAttribute('data-aid');
        var sTid = scoreBtn.getAttribute('data-tid');
        MGrade.setScore(
          _cid,
          /** @type {string} */ (sSid),
          /** @type {string} */ (sAid),
          /** @type {string} */ (sTid),
          score,
        );
        return;
      }

      if (action === 'm-grade-crit') {
        MGrade.setCriterionScore(
          _cid,
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-critid')),
          parseInt(/** @type {string} */ (target.getAttribute('data-score')), 10),
        );
        return;
      }

      if (action === 'm-grade-view') {
        MGrade.setGradeView(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-view')),
        );
        return;
      }

      if (action === 'm-grade-checks') {
        MGrade.toggleChecklist(
          _cid,
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-critid')),
        );
        return;
      }

      // Nothing in: a criterion's "Not scored" row opens the card's levels.
      if (action === 'm-paper-crit') {
        MGrade.openPaperCriterion(
          _cid,
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {string} */ (target.getAttribute('data-aid')),
          parseInt(/** @type {string} */ (target.getAttribute('data-idx')), 10),
        );
        return;
      }

      if (action === 'm-grade-crit-comment') {
        MGrade.openCritComment(target);
        return;
      }

      if (action === 'm-grade-crit-own') {
        MGrade.openCritOwn(target);
        return;
      }

      if (action === 'm-grade-tick') {
        MGrade.tickCheck(
          _cid,
          /** @type {string} */ (target.getAttribute('data-sid')),
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-critid')),
          /** @type {string} */ (target.getAttribute('data-checkid')),
          target.checked,
        );
        return;
      }

      if (action === 'm-grade-mod') {
        var modBox = /** @type {HTMLElement} */ (target.closest('.m-score-mods'));
        if (modBox.getAttribute('data-critid')) {
          MGrade.setCriterionMod(
            _cid,
            /** @type {string} */ (modBox.getAttribute('data-sid')),
            /** @type {string} */ (modBox.getAttribute('data-aid')),
            /** @type {string} */ (modBox.getAttribute('data-critid')),
            parseInt(
              /** @type {string} */ (
                /** @type {HTMLElement} */ (target.closest('[data-mod]')).getAttribute('data-mod')
              ),
              10,
            ),
          );
          return;
        }
        MGrade.setScoreMod(
          _cid,
          /** @type {string} */ (modBox.getAttribute('data-sid')),
          /** @type {string} */ (modBox.getAttribute('data-aid')),
          /** @type {string} */ (modBox.getAttribute('data-tid')),
          parseInt(
            /** @type {string} */ (/** @type {HTMLElement} */ (target.closest('[data-mod]')).getAttribute('data-mod')),
            10,
          ),
        );
        return;
      }

      if (action === 'm-grade-completion') {
        var cmpGroup = /** @type {HTMLElement} */ (target.closest('.m-cmp-group'));
        MGrade.setCompletion(
          _cid,
          /** @type {string} */ (cmpGroup.getAttribute('data-sid')),
          /** @type {string} */ (cmpGroup.getAttribute('data-aid')),
          /** @type {HTMLElement} */ (target.closest('[data-mark]')).getAttribute('data-mark'),
        );
        return;
      }

      if (action === 'm-grade-points-inc' || action === 'm-grade-points-dec') {
        var pBtn = /** @type {HTMLElement} */ (target.closest('[data-sid]'));
        var delta = action === 'm-grade-points-inc' ? 1 : -1;
        MGrade.adjustPointsScore(
          _cid,
          /** @type {string} */ (pBtn.getAttribute('data-sid')),
          /** @type {string} */ (pBtn.getAttribute('data-aid')),
          delta,
          parseFloat(/** @type {string} */ (pBtn.getAttribute('data-max'))) || 100,
        );
        return;
      }

      if (action === 'm-grade-status') {
        var stBtn = /** @type {HTMLElement} */ (target.closest('[data-val]'));
        MGrade.setStatus(
          _cid,
          /** @type {string} */ (stBtn.getAttribute('data-sid')),
          /** @type {string} */ (stBtn.getAttribute('data-aid')),
          /** @type {string} */ (stBtn.getAttribute('data-val')),
        );
        return;
      }

      if (action === 'm-grade-separate' || action === 'm-grade-rejoin' || action === 'm-grade-rejoin-yes') {
        var gFn = {
          'm-grade-separate': MGrade.gradeSeparately,
          'm-grade-rejoin': MGrade.confirmBackToGroup,
          'm-grade-rejoin-yes': MGrade.backToGroup,
        }[action];
        gFn(
          _cid,
          /** @type {string} */ (target.getAttribute('data-aid')),
          /** @type {string} */ (target.getAttribute('data-sid')),
        );
        return;
      }

      if (action === 'm-grade-jump') {
        var idx = parseInt(/** @type {string} */ (target.getAttribute('data-idx')));
        MGrade.jumpToStudent(idx);
        return;
      }
    });

    // Tab bar clicks
    /** @type {HTMLElement} */ (document.getElementById('m-tab-bar')).addEventListener('click', function (e) {
      var tab = /** @type {HTMLInputElement} */ (e.target).closest('.m-tab-item');
      if (!tab) return;
      _switchTab(/** @type {string} */ (tab.getAttribute('data-tab')));
    });

    // Search input
    document.addEventListener('input', function (e) {
      if (/** @type {HTMLInputElement} */ (e.target).matches('[data-action="m-student-search"]')) {
        MStudents.filterList(/** @type {HTMLInputElement} */ (e.target).value);
      }
      if (/** @type {HTMLInputElement} */ (e.target).matches('[data-action="m-obs-student-search"]')) {
        if (_searchTimer) clearTimeout(_searchTimer);
        var val = /** @type {HTMLInputElement} */ (e.target).value;
        _searchTimer = setTimeout(function () {
          MObserve.filterStudentPicker(val);
        }, 150);
      }
      if (/** @type {HTMLInputElement} */ (e.target).matches('#m-obs-text')) {
        MObserve.updateSubmitState();
      }
      if (/** @type {HTMLInputElement} */ (e.target).matches('[data-pick-search]')) {
        MObserve.filterPicker(/** @type {HTMLInputElement} */ (e.target).value);
      }
    });

    // Keyboard handling for textarea in sheet
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        MC.dismissSheet();
      }
      // A row that acts as a button (role="button") answers Enter and Space as a real button does.
      if (
        (e.key === 'Enter' || e.key === ' ') &&
        /** @type {HTMLInputElement} */ (e.target) &&
        /** @type {HTMLInputElement} */ (e.target).getAttribute
      ) {
        var t = /** @type {HTMLElement} */ (e.target);
        if (t.getAttribute('role') === 'button' && t.tagName !== 'BUTTON' && t.hasAttribute('data-action')) {
          e.preventDefault();
          t.click();
        }
      }
    });

    // The browser's back (Android button, edge gesture): the top screen goes
    // back; at the root the guard entry is put back so the app stays open.
    window.addEventListener('popstate', function (e) {
      if (_ignorePop) {
        _ignorePop = false;
        return;
      }
      if (_navStacks[_activeTab] && _navStacks[_activeTab].length > 1) _popScreen(true);
      if (!(e.state && (e.state.m || e.state.guard))) history.pushState({ m: 0, guard: true }, '');
    });
  }

  /* ── Auto-boot ──────────────────────────────────────────────── */
  boot();
})();
