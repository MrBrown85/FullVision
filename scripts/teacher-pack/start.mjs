// What the app asks beside the door: that it is on screen again, and that it has opened. Loaded last.
const g = globalThis;
g.__MOBILE = true;

g.FullVisionTeacher = Object.assign(g.FullVisionTeacher || {}, {
  /** The classes are open. The app says so (Teacher.swift), and nothing waits for it now. */
  opened() {},

  /** The app is on screen again: the open class is checked for news, as when a browser's tab is shown. */
  shown() {
    g.document.dispatchEvent(new g.Event('visibilitychange'));
  },
});
