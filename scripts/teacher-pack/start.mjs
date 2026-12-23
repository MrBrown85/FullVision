// How the app starts the data layer: the data steps of the phone page's own start (teacher-mobile/shell.ts,
// _bootApp), in its order, so a class opens on the phone exactly as on the phone page. Loaded last, after every file
// it calls. Drawing, tabs and gestures are the app's own.
const g = globalThis;

// Photos waiting to send are kept by the app (files.mjs), where the web page keeps them in IndexedDB.
g.PhotoQueue.configure({ store: g.FullVisionTeacher.photoStore });

// Where the phone page draws itself again (shared/data.ts, _invalidateAndRerender) or hears that something changed, the
// app is told, and its screens read again. A local id the server has given its own id for goes with it.
g.__MOBILE = true;
const changed = (from = '', to = '') => g.FullVisionHost && g.FullVisionHost.changed(from, to);
g.GB.registerMobileRerender(() => changed());
// Bulletins say so after every read, news or not. Before the app has a Bulletins page, that must go through the web's
// check for news (data-api/bulletins.ts, tellNews), or its screens are read again every 15 seconds.
for (const type of ['fv:bulletins-changed', 'fv:resources-changed', 'fv:follow-ups-changed']) {
  g.document.addEventListener(type, () => changed());
}
g.document.addEventListener('fv:id-rekeyed', e => changed(e.detail.from, e.detail.to));

g.FullVisionTeacher = Object.assign(g.FullVisionTeacher || {}, {
  /** The teacher's classes and the one last open (or `cid`), ready to read. Gives that class's id. */
  async open(cid) {
    await g.initAllCourses();
    const active = cid || g.getActiveCourse();
    await g.initData(active);
    await g.loadSeedIfNeeded();
    g.migrateAllStudents();
    // Bulletins written offline go on where they stopped (teacher-mobile/tab-bulletins.ts, boot).
    g.resumeBulletinUploads();
    return active;
  },

  /** The app is on screen again: the open class is checked for news, as when a browser's tab is shown. */
  shown() {
    g.document.dispatchEvent(new g.Event('visibilitychange'));
  },

  /** Demo Mode, as the web's Try Demo Mode button starts it (shared/sign-in.ts): this device's data wiped and the
      sample class made by the web's own seed (CLAUDE.md rule 4). */
  async startDemo() {
    g.startDemoMode();
    return g.FullVisionTeacher.open();
  },
});
