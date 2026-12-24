import { useEffect, useRef } from 'react';

/** A file's first page. Its address is let go with it. */
export function Picture({ of }: { readonly of: Blob | undefined }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!of || !image.current) return;
    const address = URL.createObjectURL(of);
    image.current.src = address;
    return () => URL.revokeObjectURL(address);
  }, [of]);
  return of && <img ref={image} alt="" draggable={false} />;
}
