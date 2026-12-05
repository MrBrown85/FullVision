/* quizCard is on by default since G8, so Demo Mode makes its sample quizzes and every To Grade count and the
   Inbox include them. A spec about other work, or about the switch off, opens the page without it. Called before
   the page loads. */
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
