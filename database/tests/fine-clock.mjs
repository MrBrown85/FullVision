// The time in milliseconds, finer than one. The tests' two devices press within the same millisecond, which people don't.
export const fineClock = () => performance.timeOrigin + performance.now();
