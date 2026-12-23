import { useSyncExternalStore } from 'react';

/** Whether the window is as asked, as it is now and as it changes: `useMedia('(max-width: 600px)')`. */
export function useMedia(query: string): boolean {
  const watch = (tell: () => void) => {
    const list = matchMedia(query);
    list.addEventListener('change', tell);
    return () => list.removeEventListener('change', tell);
  };
  return useSyncExternalStore(watch, () => matchMedia(query).matches);
}
