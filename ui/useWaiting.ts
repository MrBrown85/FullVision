import { useEffect, useRef, useState } from 'react';

export interface Waiting {
  /** Something is waiting for the server. */
  readonly isWaiting: boolean;
  /** Starts one, in place of any before it. The answer says whether it is still wanted. */
  readonly begin: () => () => boolean;
  /** Nothing is wanted any more. */
  readonly end: () => void;
}

/** What was pressed and waits for the server. It is wanted until `end`, another `begin`, or the box is closed. */
export function useWaiting(): Waiting {
  const latest = useRef<symbol | null>(null);
  const [isWaiting, setIsWaiting] = useState(false);
  useEffect(() => {
    return () => {
      latest.current = null;
    };
  }, []);
  return {
    isWaiting,
    begin: () => {
      const mine = Symbol();
      latest.current = mine;
      setIsWaiting(true);
      return () => latest.current === mine;
    },
    end: () => {
      latest.current = null;
      setIsWaiting(false);
    },
  };
}
