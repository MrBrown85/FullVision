import { useEffect } from 'react';

/** A double click on a score opens the Grader with its first press. The second lands on whatever is now under it, so it
    counts for nothing. */
export function useOpeningPress(): void {
  useEffect(() => {
    let isOpening = true;
    const press = (event: MouseEvent) => {
      // The browser counts presses in one place: 2 is the second of a double.
      const isSecond = isOpening && event.detail === 2;
      if (isSecond) {
        event.preventDefault();
        event.stopPropagation();
      }
      isOpening = isSecond && event.type === 'mousedown';
    };
    // Before React Aria hears it, which would close the Grader on a press beside it.
    window.addEventListener('mousedown', press, { capture: true });
    window.addEventListener('click', press, { capture: true });
    return () => {
      window.removeEventListener('mousedown', press, { capture: true });
      window.removeEventListener('click', press, { capture: true });
    };
  }, []);
}
