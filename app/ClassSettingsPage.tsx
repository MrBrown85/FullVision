import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { readClassDetails, readEveryClass } from '../data-api/classDetails.ts';
import type { ClassId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { tabOf } from '../features/class-settings/model/tabs.ts';
import { ClassSettings } from '../features/class-settings/web/ClassSettings.tsx';
import css from './ClassSettingsPage.module.css';
import frame from './Frame.module.css';
import { HelpBeside } from './HelpBeside.tsx';
import { NoClasses } from './NoClasses.tsx';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { TopBar } from './TopBar.tsx';
import { useTitle } from './useTitle.ts';

/** Class Settings under the top bar, with the classes where the student list would be. The address says which class and
    tab, so a reload or Back returns to them. */
export function ClassSettingsPage() {
  const asked: { readonly manage?: unknown; readonly class?: unknown } = useSearch({ strict: false });
  const classes = useDoor(readEveryClass);
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const [isLeaving, setIsLeaving] = useState(false);
  const [helpButton, setHelpButton] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  useTitle('FullVision — Class Settings');
  const of = classes.find(({ id }) => id === asked.class) ?? (open && readClassDetails(open));
  const openGradebook = async (classId: ClassId) => {
    if (await openClass(classId)) await navigate({ to: '/gradebook' });
  };
  return (
    <>
      <TopBar isListOpen={null} onToggleList={() => {}} helpButton={setHelpButton} onLeaving={setIsLeaving} />
      <div className={frame['body']} inert={isLeaving}>
        <main className={`${frame['page']} ${css['page']}`} inert={isWaiting} aria-busy={isWaiting}>
          {of ? (
            <>
              <nav className={css['path']} aria-label="Breadcrumb">
                <Link to="/dashboard">Dashboard</Link>
                <span aria-hidden="true">›</span>
                <span aria-current="page">Class Settings</span>
              </nav>
              <ClassSettings
                of={of}
                tab={tabOf(asked.manage)}
                onGo={(classId, manage) =>
                  void navigate({
                    to: CLASS_SETTINGS_PAGE,
                    search: { manage, class: classId },
                    replace: true,
                  }).catch(reportError)
                }
                onOpenGradebook={classId => void openGradebook(classId).catch(reportError)}
                todayAt={todayAt}
              />
            </>
          ) : (
            <NoClasses />
          )}
        </main>
        <HelpBeside opener={helpButton} />
      </div>
    </>
  );
}
