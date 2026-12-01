// What teacher/router-held-press.js sets for other files to use, as the type check sees it.
declare var RouterHeldPress: {
  wait(load: Promise<any>, current: () => boolean, open: () => void, failed: () => void): Promise<void>;
};
