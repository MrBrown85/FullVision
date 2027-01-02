// @ts-check
/* The phone app's shell: the tab bar, each tab's stack of screens, and what a press does. */
import { MGradeLook } from './grade-look.ts';
import { MMarkUp } from './markup.ts';
import { MObserve } from './tab-observe.ts';
import { MPullRefresh } from './pull-refresh.ts';
import { MScreenKeep, slideOut } from './screen-keep.ts';
import { MStudents } from './tab-students.ts';
import { MSweep } from './sweep.ts';
import { MTabBar } from './tab-bar.ts';
import { MTabSlide } from './tab-slide.ts';
import { paintSyncDot, showSyncTip, watchForChanges } from './redraw.ts';
import { closeSignIn, openSignIn } from './sign-in.ts';
import { MWorkWall } from './work-wall.ts';
import { deleteAccount, leaveDemo, signOut } from '../data-api/account.ts';
import { readNewestFirst } from '../data-api/assessments.ts';
import { readClassState, readClassProblem, readPicker } from '../data-api/classes.ts';
import { readClassObservations } from '../data-api/classObservations.ts';
import { keepOnDevice } from '../data-api/devicePrefs.ts';
import { countEveryClass } from '../data-api/iconCount.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { bringOthers, isDemo, openClass, openClassId, resetDemo } from '../data-api/open.ts';
import { readClassAgain } from '../data-api/readAgain.ts';
import { readLastSynced } from '../data-api/saving.ts';
import { whoIsIn } from '../data-api/signIn.ts';
import { html as markup } from '../shared/html.ts';
import { openOrSay } from './not-open.ts';

(function () {
  'use strict';

  const MC = window.MComponents;
  const APP_VERSION = '1.0';
  let _activeTab = 'students';
  const _navStacks: Record<string, string[]> = { students: [], observe: [], grade: [], bulletins: [] };
  // Where each tab was left: scroll, card, and the screens open on it.
  let _tabState: Record<string, PhoneTabState | null> = { students: null, observe: null, grade: null, bulletins: null };
  let _cid: ClassId; // set when the app boots, before any screen reads it; still null with no class yet
  let _searchTimer = null as number | null;
  // The student whose page opened the current grading screen (Grade button).
  let _gradeReturnSid: string | null = null;
  let _teacher = { name: '', email: '' };
  let _ignorePop = false; // set when Back here calls history.back(), so that popstate is not a second Back
  let _swipeActive = false; // a swipe back in progress

  /* ── Boot ───────────────────────────────────────────────────── */
  async function boot() {
    // Demo Mode has no account. A session that can't be read shows the sign-in screen, to try again on.
    const who = isDemo() ? { name: 'Demo Teacher', email: '' } : await whoIsIn();
    if (!who) {
      _hideLoader();
      openSignIn(boot);
      return;
    }
    _teacher = who;
    closeSignIn();
    _resetHistory();
    await _bootApp();
  }

  async function _bootApp() {
    MTabBar.listen();
    const opened = await openOrSay();
    if (opened === undefined) return;
    _cid = opened as ClassId;
    MC.setupOfflineDetection();
    // The tab tapped while the classes came, or the one last used on this device; Students the first time.
    _activeTab = MTabBar.open(_switchTab);
    MTabBar.paint(_activeTab);
    _renderTab(_activeTab);
    _bindEvents();
    // Add Work, Then Grade It opens the grader on the work just filed.
    if (window.MAddWork) {
      MAddWork.configure({
        onGrade: function (cid: string, aid: string, sid: string) {
          if (cid === _cid) _openGraderAt(sid, aid, true);
        },
      });
    }
    // Split a Scan (B7): a class switched there is the app's class too.
    if (window.MSplitScan)
      MSplitScan.configure({
        onClass: function (cid: string) {
          _cid = toClassId(cid);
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
    // The teacher's other classes load in the background, for switching to one and for the icon's count.
    const loadOthers = () => bringOthers().then(countEveryClass);
    if (typeof requestIdleCallback === 'function') requestIdleCallback(loadOthers, { timeout: 3000 });
    else setTimeout(loadOthers, 1500);

    watchForChanges(function () {
      // A sweep in progress redraws in place instead of losing its place.
      if (_activeTab === 'observe' && MSweep.isOpen()) MSweep.refresh();
      else _rerenderActiveTab();
    });
  }

  /* ── History ─────────────────────────────────────────────────
     The app's root entry, then a guard entry: a back press at the root
     lands on the root entry and the guard is put back, so the browser never
     leaves the app. Each pushed screen adds an entry {m: depth}. */
  function _resetHistory() {
    history.replaceState({ m: 0 }, '', location.pathname);
    history.pushState({ m: 0, guard: true }, '');
  }

  // Pull to refresh's reload (teacher-mobile/pull-refresh.ts).
  async function _doRefresh() {
    try {
      const timeout = new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error('timeout'));
        }, 8000);
      });
      await Promise.race([Promise.all([readClassAgain(_cid), window.MBulletins && MBulletins.refresh()]), timeout]);
      if (['failed', 'offline'].includes(readClassState(_cid))) throw new Error('could not reach the server');
    } catch (e) {
      console.warn('Pull-to-refresh error:', e);
      // prettier-ignore
      const msg = (e as Error).message === 'timeout' ? 'Sync timed out' : 'Refresh failed — ' + ((e as Error).message || 'unknown error');
      MC.showToast(msg);
    }
  }

  function _hideLoader() {
    const el = document.getElementById('m-loading') as HTMLElement;
    if (!el || el.style.display === 'none') return;
    el.classList.add('is-done');
    setTimeout(function () {
      el.style.display = 'none';
    }, 250);
  }

  /* ── Tab switching ──────────────────────────────────────────── */
  function _switchTab(tab: string) {
    if (tab === _activeTab) return;
    MGradeLook.flush(); // a return held for Undo goes now
    const slide = MTabSlide.take(_activeTab, tab); // the page leaving, before the new tab is drawn
    _tabState[_activeTab] = _captureTabState();
    _activeTab = tab;
    _gradeReturnSid = null;
    MTabBar.remember(tab);
    MTabBar.paint(tab);
    _renderTab(tab);
    _restoreTabState(_tabState[tab]);
    _tabState[tab] = null;
    MTabSlide.play(slide); // the page slides the way the tab lies in the bar (tab-slide.ts)
  }

  // The active tab, drawn again from the data, in the same place.
  function _rerenderActiveTab() {
    const state = _captureTabState();
    _renderTab(_activeTab);
    _restoreTabState(state);
  }

  /* ── Tab state: each tab stays where it was left ──────────── */
  function _captureTabState() {
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    const screens = stack ? stack.querySelectorAll('.m-screen') : [];
    if (!screens.length) return null;
    const state = {
      keep: MScreenKeep.capture(screens[0]),
      cardIndex: _activeTab === 'students' && MStudents.getCardIndex ? MStudents.getCardIndex() : 0,
      gradeReturnSid: _gradeReturnSid,
      pushed: [] as PhonePushedScreen[],
    };
    for (let i = 1; i < screens.length; i++) {
      const raw = screens[i].getAttribute('data-restore');
      if (!raw) continue;
      state.pushed.push({ desc: JSON.parse(raw), keep: MScreenKeep.capture(screens[i]) });
    }
    return state;
  }

  function _restoreTabState(state: PhoneTabState | null | undefined) {
    if (!state) return;
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    const root = stack.querySelector('.m-screen');
    if (!root) return;
    if (state.cardIndex && MStudents.goToCard) MStudents.goToCard(state.cardIndex);
    MScreenKeep.restore(root, state.keep);
    state.pushed.forEach(_restorePushed);
    _gradeReturnSid = state.gradeReturnSid;
  }

  // A screen that was open on this tab, put back without the slide.
  function _restorePushed(p: PhonePushedScreen) {
    const desc = p.desc;
    let html;
    if (desc.kind === 'detail') html = MStudents.renderDetail(_cid, desc.sid as string);
    else if (desc.kind === 'swiper')
      html = MGrade.renderSwiper(_cid, desc.aid as string, {
        only: desc.only,
        pinned: p.keep && p.keep.grade ? p.keep.grade.ids : null, // the students it had (screen-keep.ts)
        ids: desc.ids,
        student: desc.student,
        aids: desc.aids,
        kinds: desc.kinds,
      });
    else if (desc.kind === 'sweep') html = MSweep.render(_cid, { keep: true });
    if (!html) return;
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    const below = stack.querySelector('.m-screen:last-child') as HTMLElement | null;
    const tmp = document.createElement('div');
    // html-safe: html is MStudents.renderDetail, MGrade.renderSwiper or MSweep.render, each checked to escape its text.
    tmp.innerHTML = html;
    const screen = tmp.firstElementChild as HTMLElement;
    screen.classList.remove('m-screen-hidden');
    screen.setAttribute('data-restore', JSON.stringify(desc));
    stack.appendChild(screen);
    if (below) below.style.display = 'none';
    _navStacks[_activeTab].push('detail');
    const navBar = screen.querySelector('.m-nav-bar');
    if (navBar) MC.setupScrollTitle(screen, navBar.id);
    if (desc.kind === 'swiper') MGrade.setupSwiper(_cid, desc.aid as string);
    MScreenKeep.restore(screen, p.keep);
  }

  /* ── Delete Account ─────────────────────────────────────────
     Asked in the Settings sheet's own place. Done, the page leaves for the sign-in page. */
  function askToDelete(sheet: Element | null, problem: string) {
    if (!sheet) return;
    // html-safe: deleteHtml escapes its words.
    sheet.innerHTML = MSettingsSheet.deleteHtml(problem);
    (sheet.querySelector('#m-set-delete-title') as HTMLElement).focus();
  }

  async function deleteNow(button: HTMLInputElement) {
    const sheet = button.closest('.m-set-sheet');
    button.disabled = true;
    try {
      let done = await deleteAccount(false);
      if (done.lost) {
        if (!window.confirm(done.lost + ' Delete your account anyway?')) return;
        done = await deleteAccount(true);
      }
      if (done.problem) askToDelete(sheet, done.problem);
    } finally {
      button.disabled = false;
    }
  }

  /* ── Demo Mode pill ─────────────────────────────────────────
     In Demo Mode each tab's top bar (MC.tabBar) shows the amber Demo pill at
     its left. A tap opens a sheet with the same items as the desktop panel. */
  const DEMO_SECONDARY_STYLE = 'background:var(--surface-2);color:var(--text);border:none';

  function _demoSheetHtml() {
    return '<div class="m-demo-sheet" role="dialog" aria-labelledby="m-demo-title">' + _demoSheetInnerHtml() + '</div>';
  }

  // signOut stopped because changes have not reached the server: say so,
  // in the sheet, with Leave Demo Mode (deletes them) and Cancel.
  function _demoUnsentConfirmHtml(words: string, href: string) {
    return (
      '<h2 class="m-demo-title" id="m-demo-title">Unsent Changes</h2>' +
      '<p class="m-demo-text">' +
      MC.esc(words) +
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
    const secondary = DEMO_SECONDARY_STYLE;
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

  // In place of the class on every tab: its bar, with the class switcher, and one sentence.
  function _classProblemScreen(problem: 'offline' | 'failed') {
    const sentence =
      problem === 'offline'
        ? 'This class needs a connection to open the first time after the update.'
        : 'This class could not be loaded. It will try again in a moment.';
    const bar = MC.tabBar(_cid, { id: 'class-state' });
    const said = markup`<div class="m-empty"><div class="m-empty-subtitle">${sentence}</div></div>`;
    return `<div class="m-screen" id="m-screen-class-state">${bar}<div class="m-screen-content">${said}</div></div>`;
  }

  function _renderTab(tab: string) {
    // Clean up previous tab's resources
    if (MStudents.destroyCardStack) MStudents.destroyCardStack();
    // The Grade tab's red count follows the class's work waiting.
    if (window.MGradePhotos) MGradePhotos.syncTabBadge(_cid);

    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    stack.innerHTML = '';
    _navStacks[tab] = [];

    // as it was while the tabs' files were globals; set by the tab below
    let html!: string;
    const problem = readClassProblem(_cid); // no saved copy and the load failed: no tab draws the class
    if (problem) {
      html = _classProblemScreen(problem);
    } else if (tab === 'students') {
      html = MStudents.renderList(_cid);
    } else if (tab === 'observe') {
      html = MObserve.renderFeed(_cid);
    } else if (tab === 'grade') {
      html = MGrade.renderPicker(_cid);
    }
    if (window.MBulletins) html = MBulletins.tab(tab, _cid, html); // the fourth tab (B1f), behind its build flag
    // html-safe: html is MStudents.renderList, MObserve.renderFeed, MGrade.renderPicker, MBulletins.render or _classProblemScreen, each checked to escape its text.
    stack.innerHTML = html;
    _navStacks[tab].push(tab);

    // The saved filters (renderPicker draws every cell; filterAssessments hides those that don't match).
    if (tab === 'grade' && !problem) MGrade.filterAssessments(_cid);

    // Setup scroll → large title collapse
    const screen = stack.querySelector('.m-screen');
    if (screen) {
      const navBarId = screen.querySelector('.m-nav-bar')
        ? (screen.querySelector('.m-nav-bar') as HTMLElement).id
        : null;
      if (navBarId) MC.setupScrollTitle(screen as HTMLElement, navBarId);
    }

    // Initialize card stack for students tab
    if (tab === 'students' && !problem && MStudents.initCardStack) {
      MStudents.initCardStack(_cid);
    }
    // The sync light is drawn fresh with each render; show the current state.
    paintSyncDot();
  }

  // The top bar's class list, or Open Class on a photo warning.
  function _switchClass(newCid: string | null) {
    if (!newCid || newCid === _cid) return;
    MGradeLook.flush(); // a return held for Undo goes now
    const picked = (_cid = toClassId(newCid));
    // Screens left open on each tab belong to the old class.
    _tabState = { students: null, observe: null, grade: null };
    _gradeReturnSid = null;
    document.body.setAttribute('aria-busy', 'true');
    const settle = function (switched: boolean) {
      document.body.removeAttribute('aria-busy');
      if (switched) MC.dismissSheet(); // failed: the sheet stays
      _renderTab(_activeTab);
    };
    openClass(picked).then(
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
  function _pushScreen(html: string, restore: PhoneScreenDesc) {
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    const current = stack.querySelector('.m-screen:last-child') as HTMLElement;

    // Insert new screen
    const tmp = document.createElement('div');
    // html-safe: every caller passes MGrade.renderSwiper, MStudents.renderDetail or MSweep.render, each checked to escape its text.
    tmp.innerHTML = html;
    const newScreen = tmp.firstElementChild as HTMLElement;
    if (restore) newScreen.setAttribute('data-restore', JSON.stringify(restore));
    newScreen.classList.add('m-push-enter');
    stack.appendChild(newScreen);
    // A student's profile measures its long answers.
    if (window.MStudentDetail) MStudentDetail.opened(newScreen);
    // A pushed screen with its own sync dot shows the current state.
    paintSyncDot();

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
          const isLeaving = _swipeActive || newScreen.matches('.m-pop-exit-active'); // already on its way back out
          if (newScreen.parentNode && !isLeaving) current.style.display = 'none';
        }
        newScreen.classList.remove('m-push-enter-active');

        // Setup scroll for new screen
        const navBar = newScreen.querySelector('.m-nav-bar');
        if (navBar) MC.setupScrollTitle(newScreen, navBar.id);
      }, 240);
    });
  }

  // `fromHistory`: the browser's own back already removed the entry.
  function _popScreen(fromHistory?: boolean) {
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    const screens = stack.querySelectorAll('.m-screen');
    if (screens.length < 2) return;

    const top = screens[screens.length - 1] as HTMLElement;
    const below = screens[screens.length - 2] as HTMLElement;
    if (top.id === 'm-screen-grade-swiper') MGradeLook.flush(); // a return held for Undo goes now
    if (_gradeReturnSid && top.id === 'm-screen-grade-swiper') {
      _returnToStudent(_gradeReturnSid, top);
      return;
    }

    _refreshUnder(below);
    below.style.display = '';
    below.classList.add('m-pop-enter');
    slideOut(top);

    requestAnimationFrame(function () {
      below.classList.remove('m-pop-enter');
      below.classList.add('m-pop-enter-active');
      setTimeout(function () {
        _finishPop(top, below, fromHistory);
      }, 240);
    });
  }

  /* The Grade tab's list, about to show again from under a grading screen:
     its To Return list and count follow what was graded or returned there.
     Nothing is drawn in a class that holds no grades. */
  function _refreshUnder(below: HTMLElement | null) {
    if (below && below.id === 'm-screen-grade-picker') MGrade.refreshToReturn(_cid);
  }

  function _finishPop(top: HTMLElement, below: HTMLElement, fromHistory: boolean | undefined) {
    // Drawn again meanwhile, the tab has already counted its screens without this one.
    if (top.isConnected) _navStacks[_activeTab].pop();
    top.remove();
    below.classList.remove('m-pop-enter-active');
    if (top.id === 'm-screen-obs-sweep') MSweep.close();
    // Drop the screen's history entry too, when it has one (a screen put back by a tab switch has none).
    if (!fromHistory && history.state && history.state.m > 0) {
      _ignorePop = true;
      history.back();
    }
  }

  /* Back from a grading screen that a student page's Grade button opened:
     that student's page again, on the Students tab, with the usual slide. */
  function _returnToStudent(sid: string, top: HTMLElement) {
    // The grading screen leaves the Grade tab for good.
    (top.parentNode as Node).removeChild(top);
    _switchTab('students');
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    // The tab switch usually puts the student's page back itself.
    let screen = stack.querySelector('.m-screen:last-child') as HTMLElement;
    if (!(
      screen &&
      screen.id === 'm-screen-student-detail' &&
      screen.getAttribute('data-restore') === JSON.stringify({ kind: 'detail', sid: sid })
    )) {
      const list = screen;
      const tmp = document.createElement('div');
      tmp.innerHTML = MStudents.renderDetail(_cid, sid);
      screen = tmp.firstElementChild as HTMLElement;
      screen.classList.remove('m-screen-hidden');
      screen.setAttribute('data-restore', JSON.stringify({ kind: 'detail', sid: sid }));
      stack.appendChild(screen);
      if (window.MStudentDetail) MStudentDetail.opened(screen);
      if (list) list.style.display = 'none';
      _navStacks[_activeTab].push('detail');
      const navBar = screen.querySelector('.m-nav-bar');
      if (navBar) MC.setupScrollTitle(screen, navBar.id);
    }

    stack.appendChild(top);
    screen.classList.add('m-pop-enter');
    slideOut(top);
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
    const stack = document.getElementById('m-nav-stack') as HTMLElement;
    const EDGE = 28;
    let top: HTMLElement | null = null;
    let below: HTMLElement | null = null;
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let dx = 0;
    let width = 0;
    let decided = false;
    let active = false;
    stack.addEventListener(
      'touchstart',
      function (e) {
        top = null;
        off();
        const screens = stack.querySelectorAll('.m-screen');
        if (screens.length < 2) return;
        if (!(document.getElementById('m-sheet-backdrop') as HTMLElement).classList.contains('u-hidden')) return;
        const t = e.touches[0];
        if (t.clientX > EDGE) return;
        const candidate = screens[screens.length - 1];
        // Back from this screen goes somewhere else; the plain pop handles it.
        if (_gradeReturnSid && candidate.id === 'm-screen-grade-swiper') return;
        top = candidate as HTMLElement;
        below = screens[screens.length - 2] as HTMLElement;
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
    const off = function () {
      stack.removeEventListener('touchmove', move);
    };
    stack.addEventListener('touchcancel', off, { passive: true });

    function move(e: TouchEvent) {
      if (!top) return;
      const t = e.touches[0];
      dx = t.clientX - startX;
      const dy = t.clientY - startY;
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
        (below as HTMLElement).style.display = '';
        (top as HTMLElement).classList.add('m-swipe-back');
        (below as HTMLElement).classList.add('m-swipe-back');
      }
      e.preventDefault();
      const x = Math.max(0, dx);
      (top as HTMLElement).style.transform = 'translateX(' + x + 'px)';
      (below as HTMLElement).style.transform = 'translateX(' + -0.3 * (width - x) + 'px)';
      (below as HTMLElement).style.setProperty('--m-dim', String(0.12 * (1 - x / width)));
    }
    stack.addEventListener(
      'touchend',
      function () {
        off();
        if (!top || !active) {
          top = null;
          return;
        }
        const t = top;
        const b = below as HTMLElement;
        top = null;
        _swipeActive = false;
        const velocity = dx / Math.max(Date.now() - startT, 1);
        const goBack = dx > width / 3 || velocity > 0.4;
        t.classList.remove('m-swipe-back');
        b.classList.remove('m-swipe-back');
        t.style.transform = '';
        b.style.removeProperty('--m-dim');
        if (goBack) {
          b.style.transform = '';
          slideOut(t);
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
     that student's work only, a tab for each piece. */
  function _openWorkWall(cid: string, aid: string) {
    return MWorkWall.open(cid, aid, {
      onGrade: function (sid: string, ids: string[]) {
        // The wall answers for the class it was opened on, while it still shows.
        if (_cid !== cid || !MWorkWall.isOpen()) return;
        MWorkWall.close(true);
        _gradeInOrder(aid, sid, ids);
      },
    });
  }

  // The grader on `ids`, in that order, at `sid`, from the Grade tab's list.
  function _gradeInOrder(aid: string, sid: string, ids: string[]) {
    const html = MGrade.renderSwiper(_cid, aid, { ids: ids });
    _pushScreen(html, { kind: 'swiper', aid: aid, ids: ids.slice() });
    MGrade.setupSwiper(_cid, aid);
    const idx = MGrade.studentCardIndex(_cid, aid, sid);
    if (idx > 0) MGrade.jumpToStudent(idx, true);
  }

  function _openGraderAt(gradeSid: string, wantAid: string, oneStudent: boolean) {
    const pieces = readNewestFirst(_cid);
    const newest = wantAid ? pieces.find(({ id }) => id === wantAid) : pieces[0];
    // The Grade tab opens on its list: a grading screen left there would share this one's ids.
    _tabState.grade = null;
    _switchTab('grade');
    if (!newest) return;
    _gradeReturnSid = gradeSid;
    const html = MGrade.renderSwiper(_cid, newest.id, oneStudent ? { student: gradeSid } : null);
    const work = oneStudent && MGrade.studentWork ? MGrade.studentWork() : null;
    _pushScreen(
      html,
      work
        ? { kind: 'swiper', aid: newest.id, student: work.sid, aids: work.aids, kinds: work.kinds }
        : { kind: 'swiper', aid: newest.id },
    );
    // On group work the student's group card.
    const gradeIdx = MGrade.studentCardIndex(_cid, newest.id, gradeSid);
    MGrade.setupSwiper(_cid, newest.id);
    if (gradeIdx > 0) MGrade.jumpToStudent(gradeIdx, true);
  }

  /* ── Event delegation ───────────────────────────────────────── */
  function _bindEvents() {
    document.addEventListener('click', function (e) {
      const target = (e.target as HTMLElement).closest('[data-action]') as HTMLInputElement | null;
      if (!target) return;
      const action = target.getAttribute('data-action') as string;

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
          target.getAttribute('data-sid') as string,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-only') === 'student',
        );
        return;
      }
      // A tab on the grader on one student's work: that piece, in place.
      if (action === 'm-grade-student-piece') {
        MGrade.showStudentPiece(_cid, target.getAttribute('data-aid') as string);
        return;
      }

      // Add Work: from a not-in card, the students with nothing in;
      // from a student's To Grade list, that student, then the grader.
      if (action === 'm-add-work') {
        // From the row menu: its sheet goes first.
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        MAddWork.open(_cid, target.getAttribute('data-aid') as string, target.getAttribute('data-sid') as string, {
          then: target.getAttribute('data-then') === 'grade' ? 'grade' : 'next',
        });
        return;
      }

      if (action === 'm-split-scan') {
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        MSplitScan.open(_cid, target.getAttribute('data-aid') as string);
        return;
      }

      if (action === 'm-sync-dot') return showSyncTip(target); // the dot's words; red tries again
      // ⋯: the Settings sheet (Help, sign out, switch to desktop)
      if (action === 'm-settings') {
        MC.presentSheet(MSettingsSheet.html({ ..._teacher, syncedAt: readLastSynced(), version: APP_VERSION }));
        return;
      }
      // The class name in the top bar: the teacher's classes, the open one ticked.
      if (action === 'm-class-switch') {
        const classes = readPicker(_cid);
        MC.presentSheet(
          '<div class="m-class-sheet" role="group" aria-label="Choose a Class">' +
            '<h2 class="m-class-sheet-title">Choose a Class</h2>' +
            classes
              .map(function (c) {
                const open = c.id === _cid;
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
        const picked = target.getAttribute('data-cid');
        if (picked === _cid) MC.dismissSheet();
        else _switchClass(picked);
        return;
      }
      // Open Class on a photo warning: opening it keeps the photos.
      if (action === 'm-photo-expiry-open') return _switchClass(target.getAttribute('data-cid'));

      if (action === 'm-demo-menu') {
        MC.presentSheet(_demoSheetHtml());
        return;
      }
      // Create an Account and Sign In leave Demo Mode first: a teacher who
      // entered it while signed in is signed out.
      if (action === 'm-demo-signup' || action === 'm-demo-signin') {
        const demoHref = action === 'm-demo-signup' ? '/login.html#signup' : '/login.html';
        const leaveSheet = target.closest('.m-demo-sheet');
        leaveDemo(demoHref, false).then(function (lost) {
          if (!lost || !leaveSheet) return;
          // html-safe: _demoUnsentConfirmHtml escapes both.
          leaveSheet.innerHTML = _demoUnsentConfirmHtml(lost, demoHref);
        });
        return;
      }
      if (action === 'm-demo-leave-confirm') {
        MC.dismissSheet();
        leaveDemo(target.getAttribute('data-href') as string, true);
        return;
      }
      // Reset Demo Data asks first, inside the sheet, as the desktop's
      // confirm does; Reset runs it and reloads the sample class.
      if (action === 'm-demo-reset') {
        const demoSheet = target.closest('.m-demo-sheet');
        // html-safe: _demoResetConfirmHtml is fixed markup.
        if (demoSheet) demoSheet.innerHTML = _demoResetConfirmHtml();
        return;
      }
      if (action === 'm-demo-reset-cancel') {
        const cancelSheet = target.closest('.m-demo-sheet');
        // html-safe: _demoSheetInnerHtml is fixed markup.
        if (cancelSheet) cancelSheet.innerHTML = _demoSheetInnerHtml();
        return;
      }
      if (action === 'm-demo-reset-confirm') {
        MC.dismissSheet();
        resetDemo().then(() => window.location.reload()); // the photos added to it go too
        return;
      }

      if (action === 'm-switch-desktop') {
        keepOnDevice('td-mobile-pref', 'desktop');
        window.location.href = '/dashboard';
        return;
      }

      if (action === 'm-sign-out') {
        MC.dismissSheet();
        signOut(false).then(unsent => {
          if (unsent && window.confirm(unsent + ' Sign out anyway?')) signOut(true);
        });
        return;
      }

      if (action === 'm-delete-account') {
        askToDelete(target.closest('.m-set-sheet'), '');
        return;
      }
      if (action === 'm-delete-account-yes') {
        deleteNow(target);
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
        MStudents.jumpToStudent(target.getAttribute('data-sid') as string);
        return;
      }

      if (action === 'm-sort') {
        MStudents.showSortSheet();
        return;
      }

      if (action === 'm-set-sort') {
        const sortMode = target.getAttribute('data-mode');
        if (sortMode) MStudents.setSortMode(sortMode);
        return;
      }

      if (action === 'm-student-detail') {
        const sid = target.getAttribute('data-sid') as string;
        const html = MStudents.renderDetail(_cid, sid);
        _pushScreen(html, { kind: 'detail', sid: sid });
        return;
      }

      if (action === 'm-toggle-section') {
        const card = target.closest('.m-section-card');
        if (card) {
          card.classList.toggle('m-expanded');
          card.setAttribute('aria-expanded', String(card.classList.contains('m-expanded')));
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
        const qmSid = target.getAttribute('data-sid');
        MObserve.presentQuickMenu(_cid, qmSid as string);
        return;
      }

      if (action === 'm-obs-quick-post') {
        const qpSid = target.getAttribute('data-sid');
        const tmplKey = target.getAttribute('data-template');
        MObserve.quickPost(_cid, qpSid as string, tmplKey as string);
        return;
      }

      if (action === 'm-obs-quick-compose') {
        const qcSid = target.getAttribute('data-sid');
        MC.dismissSheet();
        setTimeout(function () {
          MObserve.resetSheetState();
          MObserve.presentNewObsSheet(_cid, qcSid);
        }, 400);
        return;
      }

      if (action === 'm-obs-edit') {
        const editObId = target.getAttribute('data-obid');
        const editSid = target.getAttribute('data-sid');
        if (editObId && editSid) MObserve.presentEditObsSheet(_cid, editSid, editObId);
        return;
      }

      if (action === 'm-obs-delete') {
        const obId = target.getAttribute('data-obid');
        const obSid = target.getAttribute('data-sid');
        // One with follow-ups asks first, in the sheet itself (holdDelete).
        const asks = readClassObservations(_cid).find(({ id }) => id === obId)?.followUps.length;
        if (target.closest('.m-sheet')) {
          if (!asks) MC.dismissSheet();
          MObserve.resetSheetState();
        }
        if (obId && obSid) MObserve.holdDelete(_cid, obSid, obId);
        return;
      }

      if (action === 'm-obs-filter') {
        const filter = target.getAttribute('data-filter');
        MObserve.applyFilter(_cid, filter as string);
        return;
      }

      if (action === 'm-obs-pick-student') {
        MObserve.toggleStudentPicker();
        return;
      }

      if (action === 'm-obs-select-student') {
        const stuId = target.getAttribute('data-sid');
        MObserve.selectStudent(stuId as string);
        return;
      }

      if (action === 'm-obs-remove-student') {
        e.stopPropagation();
        const rmId = target.getAttribute('data-sid');
        MObserve.selectStudent(rmId as string); // toggle off
        return;
      }

      if (action === 'm-obs-sentiment') {
        MObserve.setSentiment(target.getAttribute('data-val') as string);
        return;
      }

      if (action === 'm-obs-context') {
        MObserve.setContext(target.getAttribute('data-val') as string);
        return;
      }

      if (action === 'm-obs-dim') {
        MObserve.toggleDim(target.getAttribute('data-val') as string);
        return;
      }

      if (action === 'm-obs-edit-cancel') {
        MC.dismissSheet();
        return;
      }

      if (action === 'm-obs-picker') {
        MObserve.openPicker(target.getAttribute('data-kind') as string);
        return;
      }

      if (action === 'm-obs-picker-back') {
        MObserve.closePicker();
        return;
      }

      if (action === 'm-obs-pick') {
        MObserve.pick(target.getAttribute('data-kind') as string, target.getAttribute('data-val') as string, target);
        return;
      }

      if (action === 'm-obs-flag') {
        MObserve.flagFromSheet(_cid, target.getAttribute('data-sid') as string, target);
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
        const tBtn = target.closest('[data-kind]') as HTMLElement;
        MGrade.onFilterTogglePill(
          tBtn.getAttribute('data-kind') as PhoneFilterKind,
          tBtn.getAttribute('data-val') as string,
        );
        return;
      }

      if (action === 'm-grade-filter-seg') {
        const sBtn = target.closest('[data-kind]') as HTMLElement;
        MGrade.onFilterSegChange(
          sBtn.getAttribute('data-kind') as PhoneFilterKind,
          sBtn.getAttribute('data-val') as string,
        );
        return;
      }

      // Student work (S7): the row menu, the live filter's Done, the pages.
      if (action === 'm-grade-row-menu') {
        MGrade.openRowMenu(_cid, target.getAttribute('data-aid') as string, target);
        return;
      }
      // The row menu's Work Wall (S14): work-wall.ts over the Grade
      // tab. Grade in This Order closes it and opens the phone's grader on
      // the students the wall showed, in its order, at the one picked.
      if (action === 'm-work-wall') {
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        _openWorkWall(_cid, target.getAttribute('data-aid') as string);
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
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
          target,
        );
        return;
      }
      // Grade From Paper on a not-in card: Set Logan To, then a level.
      if (action === 'm-work-setto-menu') {
        MGrade.openSetTo(_cid, target.getAttribute('data-aid') as string, target.getAttribute('data-sid') as string);
        return;
      }
      if (action === 'm-work-setto') {
        MGrade.setToFromPaper(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
          parseInt(target.getAttribute('data-level') as string, 10),
        );
        return;
      }
      // Mark Up a page, from the photos full screen.
      if (action === 'm-markup-open') {
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        MMarkUp.open(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
          parseInt(target.getAttribute('data-page') as string, 10) || 0,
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
        const aid = (target.closest('[data-aid]') as HTMLElement).getAttribute('data-aid') as string;
        // A To Grade row, or the row menu's Grade the N Waiting: only the
        // work waiting. The menu's sheet goes first.
        let waitingOnly = target.getAttribute('data-only') || null;
        if (!waitingOnly && target.classList.contains('m-tg-row') && MGrade.segment && MGrade.segment() === 'tograde')
          waitingOnly = 'tograde';
        if (target.closest('#m-sheet-container')) MC.dismissSheet();
        const swiperHTML = MGrade.renderSwiper(_cid, aid, { only: waitingOnly });
        _pushScreen(
          swiperHTML,
          waitingOnly ? { kind: 'swiper', aid: aid, only: waitingOnly } : { kind: 'swiper', aid: aid },
        );
        // Wired at once, as when grading from a student: a score typed or an
        // avatar tapped while the screen slides in is not lost.
        MGrade.setupSwiper(_cid, aid);
        // A To Return row opens on the first draft.
        if (target.getAttribute('data-open') === 'draft') MGrade.jumpToFirstDraft(_cid, aid);
        return;
      }

      // Draft and Returned: Return and Next on the grading screen,
      // Return N on the To Return list, Return on a student card.
      if (action === 'm-grade-return-next') {
        MGrade.returnAndNext();
        return;
      }
      // Revisions: For Revision, its sheet's Return for Revision, Take Back.
      if (action === 'm-grade-revision') {
        MGrade.openRevisionSheet(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
        );
        return;
      }
      if (action === 'm-grade-revision-send') {
        MGrade.sendRevision(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
          target,
        );
        return;
      }
      if (action === 'm-grade-revision-takeback') {
        MGrade.takeBackRevision(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
          target.getAttribute('data-id') as string,
        );
        return;
      }
      if (action === 'm-grade-return-all') {
        MGrade.askReturnAll(_cid, target.getAttribute('data-aid') as string, target);
        return;
      }
      if (action === 'm-card-return') {
        MGrade.returnFromCard(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-sid') as string,
          target,
          function () {
            MStudents.refreshCards();
            // The row is gone: the cards keep the focus.
            const cards = document.getElementById('m-student-card-stack');
            if (cards) cards.focus({ preventScroll: true });
          },
        );
        return;
      }

      if (action === 'm-grade-score') {
        const scoreBtn = target.closest('[data-score]') as HTMLElement;
        const score = parseInt(scoreBtn.getAttribute('data-score') as string);
        const sSid = scoreBtn.getAttribute('data-sid');
        const sAid = scoreBtn.getAttribute('data-aid');
        const sTid = scoreBtn.getAttribute('data-tid');
        MGrade.setScore(_cid, sSid as string, sAid as string, sTid as string, score);
        return;
      }

      if (action === 'm-grade-crit') {
        MGrade.setCriterionScore(
          _cid,
          target.getAttribute('data-sid') as string,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-critid') as string,
          parseInt(target.getAttribute('data-score') as string, 10),
        );
        return;
      }

      if (action === 'm-grade-view') {
        MGrade.setGradeView(
          _cid,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-view') as string,
        );
        return;
      }

      if (action === 'm-grade-checks') {
        MGrade.toggleChecklist(
          _cid,
          target.getAttribute('data-sid') as string,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-critid') as string,
        );
        return;
      }

      // Nothing in: a criterion's "Not scored" row opens the card's levels.
      if (action === 'm-paper-crit') {
        MGrade.openPaperCriterion(
          _cid,
          target.getAttribute('data-sid') as string,
          target.getAttribute('data-aid') as string,
          parseInt(target.getAttribute('data-idx') as string, 10),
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
          target.getAttribute('data-sid') as string,
          target.getAttribute('data-aid') as string,
          target.getAttribute('data-critid') as string,
          target.getAttribute('data-checkid') as string,
          target.checked,
        );
        return;
      }

      if (action === 'm-grade-mod') {
        const modBox = target.closest('.m-score-mods') as HTMLElement;
        if (modBox.getAttribute('data-critid')) {
          MGrade.setCriterionMod(
            _cid,
            modBox.getAttribute('data-sid') as string,
            modBox.getAttribute('data-aid') as string,
            modBox.getAttribute('data-critid') as string,
            parseInt((target.closest('[data-mod]') as HTMLElement).getAttribute('data-mod') as string, 10),
          );
          return;
        }
        MGrade.setScoreMod(
          _cid,
          modBox.getAttribute('data-sid') as string,
          modBox.getAttribute('data-aid') as string,
          modBox.getAttribute('data-tid') as string,
          parseInt((target.closest('[data-mod]') as HTMLElement).getAttribute('data-mod') as string, 10),
        );
        return;
      }

      if (action === 'm-grade-completion') {
        const cmpGroup = target.closest('.m-cmp-group') as HTMLElement;
        MGrade.setCompletion(
          _cid,
          cmpGroup.getAttribute('data-sid') as string,
          cmpGroup.getAttribute('data-aid') as string,
          (target.closest('[data-mark]') as HTMLElement).getAttribute('data-mark'),
        );
        return;
      }

      if (action === 'm-grade-points-inc' || action === 'm-grade-points-dec') {
        const pBtn = target.closest('[data-sid]') as HTMLElement;
        const delta = action === 'm-grade-points-inc' ? 1 : -1;
        MGrade.adjustPointsScore(
          _cid,
          pBtn.getAttribute('data-sid') as string,
          pBtn.getAttribute('data-aid') as string,
          delta,
          parseFloat(pBtn.getAttribute('data-max') as string) || 100,
        );
        return;
      }

      if (action === 'm-grade-status') {
        const stBtn = target.closest('[data-val]') as HTMLElement;
        MGrade.setStatus(
          _cid,
          stBtn.getAttribute('data-sid') as string,
          stBtn.getAttribute('data-aid') as string,
          stBtn.getAttribute('data-val') as string,
        );
        return;
      }

      if (action === 'm-grade-separate' || action === 'm-grade-rejoin' || action === 'm-grade-rejoin-yes') {
        const gFn = {
          'm-grade-separate': MGrade.gradeSeparately,
          'm-grade-rejoin': MGrade.confirmBackToGroup,
          'm-grade-rejoin-yes': MGrade.backToGroup,
        }[action];
        gFn(_cid, target.getAttribute('data-aid') as string, target.getAttribute('data-sid') as string);
        return;
      }

      if (action === 'm-grade-jump') {
        const idx = parseInt(target.getAttribute('data-idx') as string);
        MGrade.jumpToStudent(idx);
        return;
      }
    });

    // Search input
    document.addEventListener('input', function (e) {
      if ((e.target as HTMLInputElement).matches('[data-action="m-student-search"]')) {
        MStudents.filterList((e.target as HTMLInputElement).value);
      }
      if ((e.target as HTMLInputElement).matches('[data-action="m-obs-student-search"]')) {
        if (_searchTimer) clearTimeout(_searchTimer);
        const val = (e.target as HTMLInputElement).value;
        _searchTimer = setTimeout(function () {
          MObserve.filterStudentPicker(val);
        }, 150);
      }
      if ((e.target as HTMLInputElement).matches('#m-obs-text')) {
        MObserve.updateSubmitState();
      }
      if ((e.target as HTMLInputElement).matches('[data-pick-search]')) {
        MObserve.filterPicker((e.target as HTMLInputElement).value);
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
        (e.target as HTMLInputElement) &&
        (e.target as HTMLInputElement).getAttribute
      ) {
        const t = e.target as HTMLElement;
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
