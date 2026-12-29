// What the app asks of the data layer beside the door: that it is on screen again, and that it has opened. The tests open
// today's layer by its own names here (open, startDemo). Loaded last, after every file it calls.
const g = globalThis;

// Photos waiting to send are kept by the app (files.mjs), where the web page keeps them in IndexedDB. The new layer has no
// photo queue: its files go as its changes do. The app keeps both kinds in one place, and only the queue's own have `ids`.
const { photoStore } = g.FullVisionTeacher;
const queued = async () => (await photoStore.list()).filter(({ ids }) => ids);
g.PhotoQueue?.configure({ store: { ...photoStore, list: queued } });
g.__MOBILE = true;

g.FullVisionTeacher = Object.assign(g.FullVisionTeacher || {}, {
  /** The teacher's classes and the one last open (or `cid`), ready to read. Gives that class's id. */
  async open(cid) {
    await g.initAllCourses();
    const active = cid || g.getActiveCourse();
    await g.initData(active);
    await g.loadSeedIfNeeded();
    g.migrateAllStudents();
    g.FullVisionTeacher.opened();
    return active;
  },

  /** The classes are open. Bulletins written offline go on where they stopped, which the new layer does by itself. */
  opened() {
    g.resumeBulletinUploads?.();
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
