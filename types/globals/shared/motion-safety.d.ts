// What shared/motion-safety.js sets for other files to use, as the type check sees it.
interface Window {
  // Ends any finite animation a stalled animation clock left unfinished (shared/motion-safety.js).
  MotionSafety: {
    scan(): void;
    // Reduce Motion is on.
    reduced(): boolean;
    // Reduce Motion's stand-in for a glide: the element fades up where it is.
    fade(el: Element | null): void;
    readonly watched: number;
    readonly finished: number;
  };
}
