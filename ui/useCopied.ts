import { useEffect, useState } from 'react';

/** Copies `text`, and says so for a moment: `[isCopied, copy]`. */
export function useCopied(text: string): [boolean, () => void] {
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => setIsCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [isCopied]);
  return [isCopied, () => void navigator.clipboard.writeText(text).then(() => setIsCopied(true), reportError)];
}
