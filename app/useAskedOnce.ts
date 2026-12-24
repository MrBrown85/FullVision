import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { useLinkedClass } from './useLinkedClass.ts';

interface Link {
  readonly course?: ClassId | undefined;
}

/** What a link to this page asks of it, besides its class, which is opened first. The address is plain again at once, so a
    reload doesn't ask twice. `isOpening` until then. Each link's `asks` is its own object, so a page answers each once. */
export function useAskedOnce<T extends Link>(
  path: '/dashboard' | '/observations' | '/bulletins',
  link: T,
): { readonly isOpening: boolean; readonly asks: T | null } {
  const open = useDoor(openClassId);
  const navigate = useNavigate();
  const [asked, setAsked] = useState<{ readonly classId: ClassId; readonly asks: T } | null>(null);
  // Another class was picked since.
  if (asked && open && asked.classId !== open) setAsked(null);
  const isOpening = Object.values(link).some(Boolean);
  // With no class named it is for the one open.
  const onStart = () => {
    const here = location.href;
    return () => {
      if (location.href !== here) return; // another page is open by now, or another link
      const classId = openClassId();
      if (classId) setAsked({ classId, asks: link });
      navigate({ to: path, search: {}, replace: true }).catch(reportError);
    };
  };
  useLinkedClass(isOpening ? (link.course ?? open) : null, onStart, link);
  return { isOpening, asks: asked?.asks ?? null };
}
