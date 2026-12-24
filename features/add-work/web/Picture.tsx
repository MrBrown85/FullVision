import { useEffect, useRef } from 'react';

/** A page's picture. Its address is let go with it. */
export function Picture({ of, alt = '' }: { readonly of: Blob | null | undefined; readonly alt?: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!of || !image.current) return;
    const address = URL.createObjectURL(of);
    image.current.src = address;
    return () => URL.revokeObjectURL(address);
  }, [of]);
  return of && <img ref={image} alt={alt} draggable={false} />;
}
