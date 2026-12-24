import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

interface Asked {
  readonly classId: ClassId;
  /** Each link's own object, so a page answers each once. */
  readonly asks: URLSearchParams;
}

/** What a link to this page asks of it, besides its class, which is opened first. The address is plain again at once, so a
    reload doesn't ask twice. `isOpening` until then. */
export function useAskedOnce(path: '/observations' | '/bulletins'): {
  readonly isOpening: boolean;
  readonly asks: URLSearchParams | null;
} {
  // On the way to another page the address is already that page's.
  const search = useLocation({ select: ({ pathname, searchStr }) => (pathname === path ? searchStr : '') });
  const open = useDoor(openClassId);
  const navigate = useNavigate();
  const [asked, setAsked] = useState<Asked | null>(null);
  // Another class was picked since.
  if (asked && open && asked.classId !== open) setAsked(null);
  useEffect(() => {
    if (!search) return;
    const asks = new URLSearchParams(search);
    const course = asks.get('course');
    const here = location.href;
    const opening = course && course !== openClassId() ? openClass(toClassId(course)) : Promise.resolve(true);
    opening
      .catch(reportError)
      .then(() => {
        const classId = openClassId();
        if (location.href !== here) return undefined; // another page is open by now
        if (classId) setAsked({ classId, asks });
        return navigate({ to: path, search: {}, replace: true });
      })
      .catch(reportError);
  }, [search, path, navigate]);
  return { isOpening: search !== '', asks: asked?.asks ?? null };
}
