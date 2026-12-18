import type { StudentPageState } from './student.ts'; // @ts-check
/* The App Icon Count on the student page (docs/plans/badge-push-plan.md):
   everything new for the student on the home-screen icon, and its switch
   in Settings. shared/app-badge.js puts the number on the icon; this file
   works it out and answers the switch.

   The number is what the page itself shows, added up:
   - every class's "to do" on this device's session (Switch Class's
     "3 to do": the server's to_do, Missing and posted work never returned
     and not Excused, which counts work just posted);
   - returned work not opened yet in the class open (the rows marked
     data-unseen, s/app.js watches them);
   - bulletins not seen yet in every class (Switch Class's "2 new",
     s/bulletins.js).
   The page is told only the open class's returned work; another class's
   returned work counts once that class is opened.

   It is set each time the page is drawn, and when the student leaves the
   app (a row seen since is no longer new). Nobody signed in, or the switch
   off, the icon has no number. It is never pushed while the app is closed
   (Colin, Nov 30: push is for teachers only), so it changes only when the
   student opens FullVision. The
   switch asks the notifications permission, which iPhone needs before an
   icon carries a number; nothing here is sent anywhere.

   The switch follows the permission: once the student has allowed
   notifications in the installed app, it is On and the number is set at
   every sign-in. Turned Off, it stays off for that session only, kept with
   the session as Text Size is (StudentPage.iconCount, s/app.js), so Log
   Out takes that choice with it. Demo Mode
   keeps it in memory. */
(function () {
  'use strict';

  var SP = window.StudentPage;
  if (!SP || !SP.addScreens) return;

  var S: StudentPageState | null = null; // the page's state (student.js)
  var busy = false; // the permission is being asked

  /* On unless the student turned it off in this session, or null with
     nobody signed in. A new sign-in starts on: with the permission already
     given, the switch shows On and the number is set without asking again
     (AppBadge.isOn needs the permission too). */
  function kept() {
    var set = typeof SP.iconCount === 'function' ? SP.iconCount() : null;
    return set === null ? null : set !== false;
  }

  /** Everything new, from what the page shows; null while no class is open.
   **/
  function count(state: StudentPageState) {
    var page = state && state.page;
    if (!page) return null;
    var n = 0;
    (Array.isArray(page.classes) ? page.classes : []).forEach(function (c) {
      if (c && c.toDo! > 0) n += c.toDo!;
    });
    (Array.isArray(page.assessments) ? page.assessments : []).forEach(function (a) {
      if (a && a.unseen) n++;
    });
    var news = typeof SP.bulletinNews === 'function' ? SP.bulletinNews(state) : null;
    Object.keys(news || {}).forEach(function (k) {
      if (news![k] > 0) n += news![k];
    });
    return n;
  }

  /** The number on the icon, now.
   **/
  function sync(state: StudentPageState) {
    var AB = window.AppBadge;
    if (!AB) return;
    var on = kept();
    if (!AB.isOn(!!on)) {
      AB.clear();
      return;
    }
    var n = count(state);
    if (n != null) AB.set(n);
  }

  /* What Settings draws (s/settings.js iconCountHtml), or null: not the
     installed app, or nobody signed in. */
  SP.iconCountView = function () {
    var AB = window.AppBadge;
    if (!AB || !AB.offered('student') || kept() === null) return null;
    return { on: AB.isOn(!!kept()), busy: busy, line: AB.line({}) };
  };

  function redraw() {
    if (S && S.screen === 'assignments' && S.settings && typeof SP.paint === 'function') {
      SP.paint('[data-act="icon-count"]');
    }
  }

  /* The switch tapped. On asks the permission now, inside the tap (iPhone
     asks only then), then counts; off takes the number away. */
  function flip() {
    var AB = window.AppBadge;
    if (!AB || busy || kept() === null) return;
    if (AB.isOn(!!kept())) {
      SP.iconCount(false);
      (AB.turnOff as (app: string) => void)('student'); // bug?: turnOff() takes no argument; 'student' is ignored (shared/app-badge.ts)
      redraw();
      return;
    }
    busy = true;
    var asked = (AB.turnOn as (app: string) => ReturnType<typeof AB.turnOn>)('student'); // bug?: turnOn() takes no argument; 'student' is ignored
    redraw();
    asked.then(
      function (said: string) {
        busy = false;
        if (kept() !== null) SP.iconCount(said === 'on');
        if (S) sync(S);
        redraw();
      },
      function () {
        busy = false;
        redraw();
      },
    );
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    // Leaving the app: the icon is what is seen next.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && S) sync(S);
    });
  }

  SP.addScreens({
    file: 'icon-count',
    render: {},
    click: function (act: string) {
      if (act === 'icon-count') flip();
    },
    drawn: function (root: HTMLElement, state: StudentPageState) {
      sync(state);
    },
    share: function (state: StudentPageState) {
      S = state;
    },
    test: { iconCountOf: count },
  });
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
