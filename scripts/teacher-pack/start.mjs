// What the app asks of the data layer beside the door: that it is on screen again, and that it has opened. The tests open
// today's layer by its own names here (open, startDemo). Loaded last, after every file it calls.
import { letOldWorkGo } from '../../data-api/keptTooLong.ts';

const g = globalThis;

// Photos waiting to send are kept by the app (files.mjs), where the web page keeps them in IndexedDB. The new layer has no
// photo queue: its files go as its changes do. The app keeps both kinds in one place, and only the queue's own have `ids`.
const { photoStore } = g.FullVisionTeacher;
const queued = async () => (await photoStore.list()).filter(({ ids }) => ids);
// Sign Out clears the queue: this teacher's go, and one who was signed in before keeps theirs.
const teacher = g.v2Queue?.savedUser()?.id;
const clear = async () => {
  const theirs = (await queued()).filter(({ owner }) => !owner || owner === teacher);
  await photoStore.remove(theirs.map(({ id }) => id));
};
g.PhotoQueue?.configure({ store: { ...photoStore, list: queued, clear } });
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

  /** The classes are open. What waited for today's tables goes now: the phone may have said it is online only since the
      pack was loaded, and tells it with no event (Teacher.swift, open). */
  opened() {
    g.v2Queue?.flush().catch(g.reportError);
    g._resumeWorkUploads?.();
    g._resumeHandoutUploads?.();
    g.resumeBulletinUploads?.();
  },

  /** The app is on screen again: the open class is checked for news, as when a browser's tab is shown. */
  shown() {
    g.document.dispatchEvent(new g.Event('visibilitychange'));
  },

  /** What a teacher left here too long goes. The app asks once it knows the phone's clock is right. */
  letOldWorkGo: () => letOldWorkGo(async () => true),

  /** Demo Mode, as the web's Try Demo Mode button starts it (shared/sign-in.ts): this device's data wiped and the
      sample class made by the web's own seed (CLAUDE.md rule 4). */
  async startDemo() {
    g.startDemoMode();
    return g.FullVisionTeacher.open();
  },
});
