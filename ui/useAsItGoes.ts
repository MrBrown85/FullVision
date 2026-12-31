import { useEffect, useEffectEvent } from 'react';

/** Saves what is still being typed when its box goes with no blur: Back or a link takes the page away, or the browser tab
 * closes. */
export function useAsItGoes(save: () => void): void {
  const saveLast = useEffectEvent(save);
  useEffect(() => {
    const go = () => saveLast();
    // Before the page stops listening for its own saves.
    addEventListener('pagehide', go, { capture: true });
    return () => {
      removeEventListener('pagehide', go, { capture: true });
      go();
    };
  }, []);
}
