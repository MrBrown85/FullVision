import type { MouseEvent, RefObject } from 'react';
import { useEffectEvent, useLayoutEffect, useMemo } from 'react';
import type { Key } from 'react-aria-components';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { keepClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readClassChoice } from '../../../data-api/dashboardChoices.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { useSlide } from '../../../ui/useSlide.ts';
import type { CompetenciesTile } from '../model/competencies.ts';
import { readCompetenciesTile } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import { CurricularRows } from './CurricularRows.tsx';
import type { Ways } from './Dashboard.tsx';
import { NotCovered, ScrollList } from './ScrollList.tsx';
import { useCalmRest } from './useWhenFree.ts';

/** Read again a moment after the scores stop changing, and at once for a page or a span picked. */
function useTile(classId: ClassId): CompetenciesTile {
  'use no memo';
  const rest = useCalmRest();
  const [page, span] = [
    useDoor(() => readClassChoice('comp-page', classId)),
    useDoor(() => readClassChoice('comp-span', classId)),
  ];
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` and the choices say when to read again
  return useMemo(() => readCompetenciesTile(classId), [rest, page, span, classId]);
}

/** What the class's work has covered: two pages in one tile. */
export function Competencies(props: {
  readonly classId: ClassId;
  readonly ways: Ways;
  readonly hider: RefObject<HTMLButtonElement | null>;
  readonly onHide: (press: MouseEvent) => void;
}) {
  const { classId, ways } = props;
  const tile = useTile(classId);
  const choose = (page: Key) => keepClassChoice('comp-page', classId, String(page));
  return (
    <section className={css['tile']} aria-labelledby="dashboard-competencies">
      <Tabs className={css['tabs'] ?? ''} selectedKey={tile.page} onSelectionChange={choose}>
        <div className={css['head']}>
          <h2 className={css['title']} id="dashboard-competencies">
            {LABELS.competencies}
          </h2>
          <Pages page={tile.page} />
          <button
            ref={props.hider}
            type="button"
            className={css['hide']}
            title={LABELS.hideCompetencies}
            aria-label={LABELS.hideCompetencies}
            onClick={props.onHide}
          >
            <Icon name="sidebar" />
          </button>
        </div>
        <div className={css['window']}>
          <div className={css['pages']} data-page={tile.page}>
            <TabPanel id="curricular" className={css['page'] ?? ''} shouldForceMount>
              <Under classId={classId} tile={tile} way={LABELS.toGradebook} href={ways.gradebook} />
              <CurricularRows classId={classId} tile={tile} ways={ways} />
            </TabPanel>
            <TabPanel id="core" className={css['page'] ?? ''} shouldForceMount>
              <Under classId={classId} tile={tile} way={LABELS.toAssignments} href={ways.assignments} />
              <CoreRows tile={tile} />
            </TabPanel>
          </div>
        </div>
      </Tabs>
    </section>
  );
}

const Pages = ({ page }: { readonly page: CompetenciesTile['page'] }) => (
  <TabList className={css['pick'] ?? ''} aria-label={LABELS.competencies}>
    {(['curricular', 'core'] as const).map(id => (
      <Tab key={id} id={id} className={css['tab'] ?? ''}>
        {id === page && <Pill page={id} />}
        <span className={css['words']}>{LABELS[id]}</span>
      </Tab>
    ))}
  </TabList>
);

/** In the lit tab. The tabs are drawn a moment after this tile is, so each pill slides on from the one that went. */
function Pill({ page }: { readonly page: string }) {
  const { pill, hold } = useSlide(page, 'competencies');
  const going = useEffectEvent(hold);
  useLayoutEffect(() => () => going(), []);
  return <span ref={pill} className={css['pill']} />;
}

/** What is counted, where to see it, and what the numbers under it are. */
function Under(props: {
  readonly classId: ClassId;
  readonly tile: CompetenciesTile;
  readonly way: string;
  readonly href: string;
}) {
  const { classId, tile, way } = props;
  return (
    <div className={css['under']}>
      {tile.term && (
        <Segments
          kind="toggles"
          label={LABELS.countedOver}
          segments={[
            { id: 'term', name: tile.term },
            { id: 'year', name: LABELS.year },
          ]}
          chosen={tile.span}
          onChoose={span => keepClassChoice('comp-span', classId, span)}
        />
      )}
      <a className={css['way']} href={props.href}>
        {way}
      </a>
      <span className={css['counted']}>{way === LABELS.toGradebook ? LABELS.assessed : LABELS.tagged}</span>
    </div>
  );
}

const CoreRows = ({ tile }: { readonly tile: CompetenciesTile }) => (
  <ScrollList>
    {tile.noCore && <p className={css['none']}>{tile.noCore}</p>}
    {tile.core.map(({ name, count, fill }) => (
      <div key={name} className={css['row']}>
        <span className={css['name']}>{name}</span>
        <span className={css['count']}>{count}</span>
        <span className={css['bar']}>
          <span style={{ width: `${fill}%` }} />
        </span>
      </div>
    ))}
    <NotCovered words={tile.notTagged.words}>
      {tile.notTagged.names.map(name => (
        <li key={name}>{name}</li>
      ))}
    </NotCovered>
  </ScrollList>
);
