// Print Reports on the Mac (features/print-reports/web/OnMac.tsx) runs in a web view, on a copy of the class that can send
// nothing. What it saves is passed on to the app's engine, which saves it as the web does and sends it. Everywhere else
// nobody listens, and this does nothing.

/** What Print Reports saves as it goes. */
export type Saved = 'saveClassSetup' | 'saveCommentChange' | 'keepPrinting' | 'keepOnDevice';

let pass: ((name: Saved, asked: readonly unknown[]) => void) | null = null;

export function passSaves(to: (name: Saved, asked: readonly unknown[]) => void): void {
  pass = to;
}

export const passOn = (name: Saved, ...asked: readonly unknown[]): void => pass?.(name, asked);
