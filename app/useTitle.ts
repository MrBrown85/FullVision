import { useEffect } from 'react';

/** The name on the browser's tab and in its history, and the first thing a screen reader says of a page. */
export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
