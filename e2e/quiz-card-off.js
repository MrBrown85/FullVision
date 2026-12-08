/* A spec of the quizCard switch turned off. Once G8 turns it on by default a device cannot turn it off
   ('fv-build-quizCard' '0' changes nothing), so the off cases stub it off before the page loads. Only a spec of the
   switch itself uses this: every other spec runs with the switch as main has it. */
export function quizCardOff(page) {
  return page.addInitScript(() => {
    let flags;
    Object.defineProperty(window, 'BuildFlags', {
      configurable: true,
      get: () => flags,
      set: v => {
        flags = { on: name => name !== 'quizCard' && v.on(name) };
      },
    });
  });
}
