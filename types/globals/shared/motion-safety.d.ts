// What shared/motion-safety.js sets for other files to use, as the type check sees it.
interface Window {
  // Ends any finite animation a stalled animation clock left unfinished (shared/motion-safety.js).
  MotionSafety: {
    scan(): void;
    readonly watched: number;
    readonly finished: number;
  };
}
