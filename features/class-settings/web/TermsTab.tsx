import { readClassAgain } from '../../../data-api/readAgain.ts';
import { Card } from '../../../ui/Card.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import type { TermsDraft, TermsFrom } from '../model/termsDraft.ts';
import {
  addTerm,
  chooseYearPart,
  classPicked,
  editTerms,
  newTerms,
  pickDatesFrom,
  pressAlso,
  removeTerm,
  startTermsWith,
  typeTerm,
  useDates as takeDates,
} from '../model/termsDraft.ts';
import type { TermsTab as Shown } from '../model/termsTab.ts';
import { newTermsTab, readTermsTab } from '../model/termsTab.ts';
import parts from './Parts.module.css';
import type { TabProps } from './TabProps.ts';
import { Strip, TermRows } from './TermRows.tsx';
import css from './TermsTab.module.css';
import { useRead } from './useRead.ts';
import { useTerms } from './useTerms.ts';

interface Given {
  readonly tab: Shown;
  readonly draft: TermsDraft;
  readonly from: TermsFrom;
  readonly change: (to: TermsDraft) => void;
}

/** Reporting Terms: the class's dates as tiles, or the rows open to change. */
export function TermsTab({ of, ask }: TabProps) {
  const terms = useTerms(of, ask);
  const { from, draft, change } = terms;
  const tab = useRead(() => readTermsTab(of.id, draft));
  if (!tab || tab.isWaiting) return <p role="status">{LABELS.loading}</p>;
  const given: Given = { tab, draft, from, change };
  return (
    <Card title={tab.isOwn ? LABELS.yourOwnDates : LABELS.reportingTerms}>
      <fieldset className={parts['stack']} disabled={!tab.canChange || terms.isSaving}>
        <p className={parts['hint']}>
          {tab.isOwn ? LABELS.aboutOwnDates : tab.tiles.length ? LABELS.aboutTiles : LABELS.aboutTerms}
        </p>
        {tab.isOwn && <StartWith {...given} />}
        <YearPart {...given} />
        {tab.from && <DatesFrom {...given} />}
        {tab.tiles.length ? <Tiles {...given} /> : <Rows {...given} terms={terms} />}
      </fieldset>
      {terms.said.length > 0 && (
        <div role="alert" className={parts['notice']}>
          {terms.said.map(line => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
    </Card>
  );
}

function Tiles({ tab, draft, change }: Given) {
  return (
    <>
      <div className={css['tiles']}>
        {tab.tiles.map(({ name, dates, report }) => (
          <div key={name + dates} className={css['tile']}>
            <strong>{name}</strong>
            <span>{dates}</span>
            {report && <span>{report}</span>}
          </div>
        ))}
      </div>
      <div className={parts['between']}>
        <p className={parts['hint']}>{tab.foot}</p>
        <button type="button" className={parts['tinted']} onClick={() => change(editTerms(draft))}>
          {LABELS.editDates}
        </button>
      </div>
    </>
  );
}

/** Reporting Terms in New Class. A school or class picked before there are any terms fills them at once. */
export function NewTerms(props: {
  readonly draft: TermsDraft;
  readonly today: string;
  readonly change: (to: TermsDraft) => void;
}) {
  const { draft, today, change } = props;
  const tab = useRead(() => newTermsTab(draft, today));
  const given: Given = {
    tab,
    draft,
    from: { saved: [], today },
    change: to => change(to.picked && !to.terms.length ? takeDates(to, today) : to),
  };
  return (
    <div className={parts['stack']}>
      <p className={parts['hint']}>{tab.isOwn ? LABELS.aboutOwnDates : LABELS.aboutTerms}</p>
      {tab.isOwn && <StartWith {...given} />}
      {tab.from && <DatesFrom {...given} />}
      <Rows {...given} terms={null} />
    </div>
  );
}

function Rows({ tab, draft, change, terms }: Given & { readonly terms: ReturnType<typeof useTerms> | null }) {
  return (
    <>
      <div>
        <TermRows
          terms={draft.terms}
          problem={tab.problem}
          onType={(at, field, typed) => change(typeTerm(draft, at, field, typed))}
          onRemove={at => change(removeTerm(draft, at))}
        />
      </div>
      {tab.strip && <Strip strip={tab.strip} />}
      {tab.kept.map(line => (
        <p key={line} className={parts['notice']}>
          {line}
        </p>
      ))}
      {tab.also.length > 0 && <Also {...{ tab, draft, change }} />}
      <div className={parts['between']}>
        {tab.canAdd && (
          <button type="button" className={parts['link']} onClick={() => change(addTerm(draft))}>
            {LABELS.addTerm}
          </button>
        )}
        <p className={parts['hint']}>{tab.foot}</p>
        {terms && <SaveTerms tab={tab} terms={terms} />}
      </div>
    </>
  );
}

const SaveTerms = ({ tab, terms }: Pick<Given, 'tab'> & { readonly terms: ReturnType<typeof useTerms> }) => (
  <div className={parts['row']}>
    {tab.canCancel && (
      <button type="button" className={parts['outline']} onClick={terms.cancel}>
        {LABELS.cancel}
      </button>
    )}
    <button
      type="button"
      className={parts['main']}
      disabled={!tab.canSave}
      onClick={() => void terms.save().catch(reportError)}
    >
      {LABELS.saveTerms}
    </button>
  </div>
);

function StartWith({ tab, draft, from, change }: Given) {
  return (
    <div className={parts['row']} role="group" aria-label={LABELS.startWith}>
      <span className={parts['label']}>{LABELS.startWith}</span>
      {tab.startWith.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          className={parts['chip']}
          aria-pressed={draft.start === id}
          onClick={() => change(startTermsWith(draft, id, from))}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function YearPart({ tab, draft, from, change }: Given) {
  if (!tab.parts.length) return null;
  return (
    <div className={parts['row']}>
      <span className={parts['label']}>{LABELS.thisClassRuns}</span>
      <Segments
        label={LABELS.thisClassRuns}
        kind="toggles"
        segments={tab.parts}
        chosen={draft.part}
        onChoose={part => change(chooseYearPart(draft, part, from.today))}
      />
      {tab.partHint && <span className={parts['hint']}>{tab.partHint}</span>}
    </div>
  );
}

function DatesFrom({ tab, draft, from, change }: Given) {
  const dates = tab.from;
  if (!dates) return null;
  const pick = async (id: string) => {
    change(pickDatesFrom(draft, id));
    const other = classPicked(id);
    // Another class's dates are read fresh before they can be used.
    if (other) await readClassAgain(other);
  };
  return (
    <div className={parts['stack']}>
      <div className={parts['row']}>
        <span className={parts['label']}>{LABELS.datesFrom}</span>
        <div className={css['from']}>
          <Picker
            label={LABELS.datesFrom}
            placeholder={dates.placeholder}
            choices={dates.groups.find(({ name }) => !name)?.choices ?? []}
            groups={dates.groups.filter(({ name }) => name)}
            chosen={dates.chosen}
            onChoose={id => void pick(id).catch(reportError)}
          />
        </div>
        {dates.use && (
          <button type="button" className={parts['tinted']} onClick={() => change(takeDates(draft, from.today))}>
            {dates.use}
          </button>
        )}
        <button type="button" className={parts['outline']} onClick={() => change(newTerms(draft, from))}>
          {LABELS.createNew}
        </button>
      </div>
      {dates.preview && <p className={parts['hint']}>{dates.preview}</p>}
      {dates.hint && <p className={parts['hint']}>{dates.hint}</p>}
    </div>
  );
}

function Also({ tab, draft, change }: Pick<Given, 'tab' | 'draft' | 'change'>) {
  return (
    <div className={css['also']} role="group" aria-label={LABELS.alsoUseIn}>
      <span className={parts['label']}>{LABELS.alsoUseIn}</span>
      {tab.also.map(({ classId, name, isOn }) => (
        <button
          key={classId}
          type="button"
          className={parts['chip']}
          aria-pressed={isOn}
          onClick={() => change(pressAlso(draft, classId))}
        >
          {isOn && '✓ '}
          {name}
        </button>
      ))}
      {tab.alsoHint && <p className={parts['hint']}>{tab.alsoHint}</p>}
    </div>
  );
}
