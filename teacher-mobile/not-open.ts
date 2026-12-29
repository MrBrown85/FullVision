/* not-open.ts: what the phone shows when the teacher's classes can't be reached and none are on this device: the same
   screen, in the same words, as when the page's own files don't download (shared/entry-guard.js). */
import type { ClassId } from '../data-api/ids.ts';
import { openFullVision } from '../data-api/open.ts';

/** The class to open, or null with none. Undefined when they couldn't be reached: the screen says so. */
export async function openOrSay(): Promise<ClassId | null | undefined> {
  try {
    return await openFullVision();
  } catch (e) {
    console.warn('The classes could not be opened:', e);
    showNotOpen();
    return undefined;
  }
}

/** The loading screen, saying so, with Try Again. */
function showNotOpen() {
  const screen = document.getElementById('m-loading') as HTMLElement;
  const logo = screen.querySelector('.app-loading-mark') as HTMLElement;
  const line = (part: string, words: string) => {
    const box = document.createElement('div');
    box.className = part;
    box.textContent = words;
    return box;
  };
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'app-loading-retry';
  again.textContent = 'Try Again';
  again.addEventListener('click', () => location.reload());
  screen.replaceChildren(
    logo,
    line('app-loading-title', 'FullVision Could Not Open'),
    line('app-loading-message', 'Check your internet connection, then try again.'),
    again,
  );
  screen.setAttribute('role', 'alert');
  screen.classList.remove('is-done');
  screen.classList.add('is-failed');
  screen.style.display = '';
  again.focus();
}
