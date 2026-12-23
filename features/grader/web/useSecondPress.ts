import { useEffect } from 'react';

const pressed = ({ target }: Event) => (target instanceof Element && target.closest('button')) || target;

/** The second press of a double click counts only on what took the first. One on a score opens the Grader, and one in a
    menu closes it: the second lands on whatever is now under it, and beside the Grader it would close it. */
export function useSecondPress(): void {
  useEffect(() => {
    // None yet: what opened the Grader is behind it.
    let first: EventTarget | null = null;
    const press = (event: MouseEvent) => {
      // The browser counts presses in one place.
      if (event.detail === 1) first = pressed(event);
      if (event.detail < 2 || pressed(event) === first) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Before React Aria hears it.
    window.addEventListener('mousedown', press, { capture: true });
    window.addEventListener('click', press, { capture: true });
    return () => {
      window.removeEventListener('mousedown', press, { capture: true });
      window.removeEventListener('click', press, { capture: true });
    };
  }, []);
}
