import { useDeferredValue, useState } from 'react';
import type { StudentsAs } from '../../../data-api/dashboardChoices.ts';
import { keepStudentsAs, readStudentsAs } from '../../../data-api/dashboardChoices.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import { readStudentsBar } from '../model/students.ts';
import { StudentCards } from './StudentCards.tsx';
import { StudentGrid } from './StudentGrid.tsx';
import css from './Students.module.css';
import type { PicksKept } from './usePicks.ts';

export interface StudentsProps extends PicksKept {
  readonly classId: ClassId;
  readonly studentPage: (id: StudentId, tab?: string) => string;
}

/** The class's students, as cards or as a table. Nothing for a class with none: the page says that. */
export function Students(props: StudentsProps) {
  const as = useDoor(readStudentsAs);
  // The box answers each key at once, and the students follow.
  const search = useDeferredValue(props.picks.search);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const picks = { ...props.picks, search };
  const Shown = as === 'grid' ? StudentGrid : StudentCards;
  return (
    <section aria-label={LABELS.students} className={css['part']}>
      <Bar {...props} as={as} onRest={on => setIsPreviewing(on === 'flagged' && props.picks.show !== 'flagged')} />
      <div className={css['students']} data-previewing={isPreviewing || undefined}>
        <Shown {...props} picks={picks} />
      </div>
    </section>
  );
}

function Bar(props: StudentsProps & { readonly as: StudentsAs; readonly onRest: (on: string | null) => void }) {
  const { classId, picks, pick } = props;
  const { count, flagged, sorts } = useDoor(() => readStudentsBar(classId, picks.sort));
  return (
    <div className={css['bar']}>
      <h2 className={css['title']}>
        {LABELS.students} <span className={css['count']}>{count}</span>
      </h2>
      <Segments
        kind="toggles"
        label={LABELS.showAs}
        segments={[
          { id: 'cards', name: LABELS.cards },
          { id: 'grid', name: LABELS.grid },
        ]}
        chosen={props.as}
        onChoose={keepStudentsAs}
      />
      <div className={css['search']}>
        <SearchBox
          label={LABELS.search}
          placeholder={LABELS.searchHint}
          clearLabel={LABELS.clearSearch}
          text={picks.search}
          onType={search => pick({ search })}
        />
      </div>
      <Segments
        kind="toggles"
        label={LABELS.show}
        segments={[
          { id: 'all', name: LABELS.all },
          { id: 'flagged', name: LABELS.flagged, badge: { count: flagged, look: 'blue', digits: 2, hidesNone: true } },
        ]}
        chosen={picks.show}
        onChoose={show => pick({ show: show === 'flagged' && picks.show !== 'flagged' ? 'flagged' : 'all' })}
        onRest={props.onRest}
      />
      <div className={css['sort']}>
        <Picker label={LABELS.sort} choices={sorts} chosen={picks.sort} onChoose={sort => pick({ sort })} />
      </div>
    </div>
  );
}
