// A save that waits while its Undo message shows. The server dates what it is sent, so putting something back by sending it
// again would give it today's date: until the message goes, nothing is sent. It is sent when the message goes, when another
// save is held, and when the teacher signs out or closes the page (deletedObservation.ts does the same).
let waiting: (() => void) | null = null;

/** Sends the one that waits. */
export function sendHeld(): void {
  const send = waiting;
  waiting = null;
  send?.();
}

/** Holds a save in place of the last one, which is sent. Answers with the way to drop it: false when it has gone. */
export function holdSave(send: () => void): () => boolean {
  sendHeld();
  waiting = send;
  return () => {
    if (waiting !== send) return false;
    waiting = null;
    return true;
  };
}

window.addEventListener('pagehide', sendHeld);
