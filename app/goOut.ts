import type { MouseEvent } from 'react';

/** A press on a link out of this app, once `mayLeave` says so. One that opens a new tab leaves nothing. */
export function goOut(event: MouseEvent<HTMLAnchorElement>, mayLeave: () => Promise<boolean>): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const { href } = event.currentTarget;
  mayLeave()
    .then(isLeaving => isLeaving && location.assign(href))
    .catch(reportError);
}
