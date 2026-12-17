// @ts-check
/* A module already, as the pilot left shared/html.ts. */
export function esc(value) {
  return String(value).replace(/</g, '&lt;');
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { esc });
