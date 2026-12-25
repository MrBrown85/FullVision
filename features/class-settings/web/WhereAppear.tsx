import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import type { ClassCompetency, ClassMap } from '../../../data-api/classMap.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readLevelWords } from '../../../data-api/levelWords.ts';
import { Box } from '../../../ui/Box.tsx';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { LABELS } from '../model/labels.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import type { WordsPlace } from '../model/whereAppear.ts';
import { drawnWith, PLACES, SAMPLES } from '../model/whereAppear.ts';
import parts from './Parts.module.css';
import { useRead } from './useRead.ts';
import css from './WhereAppear.module.css';

interface Props {
  readonly classId: ClassId;
  readonly map: ClassMap;
  readonly competency: ClassCompetency;
}

/** Where a competency's words go: for each, a drawn page with the place marked. */
export function WhereAppear(props: Props & { readonly onClose: () => void }) {
  return (
    <Box
      title={LABELS.whereAppear}
      wide={720}
      head={<CloseButton label={PAGE_LABELS.close} onClose={props.onClose} />}
      onClose={props.onClose}
    >
      <Tabs orientation="vertical" className={css['body'] ?? ''}>
        <TabList className={css['tabs'] ?? ''} aria-label={LABELS.whereAppear}>
          {PLACES.map(({ id, name, where }) => (
            <Tab key={id} id={id} className={css['tab'] ?? ''}>
              {name}
              <small>{where}</small>
            </Tab>
          ))}
        </TabList>
        {PLACES.map(({ id, name, about }) => (
          <TabPanel key={id} id={id}>
            <div className={css['picture']} aria-hidden="true">
              <Picture {...props} place={id} />
            </div>
            <strong>{name}</strong>
            <p className={parts['hint']}>{about}</p>
          </TabPanel>
        ))}
      </Tabs>
    </Box>
  );
}

function Picture({ classId, map, competency, place }: Props & { readonly place: WordsPlace }) {
  const drawn = drawnWith(map, competency);
  const levels = useRead(() => readLevelWords(classId, competency.id));
  const levelAt = (at: number) => levels.find(({ level }) => level === SAMPLES[at])?.name;
  const mark = (at: number) => (at === 0 ? css['here'] : undefined);
  if (place === 'title')
    return (
      <table className={css['sheet']}>
        <tbody>
          {drawn.slice(0, 3).map(({ id, name }, at) => (
            <tr key={id}>
              <td>
                <span className={mark(at)}>{name}</span>
              </td>
              <td>{levelAt(at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  if (place === 'iCan')
    return (
      <p>
        <strong>{competency.name}</strong> {levelAt(1)}
        <br />
        <span className={css['here']}>{competency.iCan[0] ?? LABELS.noICan}</span>
      </p>
    );
  return <Columns drawn={drawn} competency={competency} isOnCode={place === 'code'} />;
}

/** The gradebook's columns by their codes. Pointing at one shows its wording. */
function Columns(props: {
  readonly drawn: readonly ClassCompetency[];
  readonly competency: ClassCompetency;
  readonly isOnCode: boolean;
}) {
  const { drawn, competency, isOnCode } = props;
  return (
    <>
      <table className={css['sheet']}>
        <tbody>
          <tr>
            <th scope="row">Student</th>
            {drawn.map(({ id, code }, at) => (
              <th key={id} scope="col">
                <span className={isOnCode && at === 0 ? css['here'] : undefined}>{code}</span>
              </th>
            ))}
          </tr>
          <tr>
            <th scope="row">Student 1</th>
            {drawn.map(({ id }, at) => (
              <td key={id}>{SAMPLES[at]}</td>
            ))}
          </tr>
        </tbody>
      </table>
      {!isOnCode && (
        <p className={css['tip']}>
          <span className={css['here']}>{competency.words}</span>
        </p>
      )}
    </>
  );
}
