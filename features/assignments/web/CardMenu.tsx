import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { duplicateWork } from '../../../data-api/classCopies.ts';
import { assignDrafts, unassign } from '../../../data-api/drafts.ts';
import { hidesChecklists, readLevelWords, setLevelWords } from '../../../data-api/grading.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import { toModuleId } from '../../../data-api/ids.ts';
import { moveWorkBeside, moveWorkTo } from '../../../data-api/workOrder.ts';
import { openPreview } from '../../../data-api/preview.ts';
import { readStudents } from '../../../data-api/students.ts';
import { hideChecklists } from '../../../data-api/checklists.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LevelDot } from '../../../ui/LevelDot.tsx';
import type { Point } from '../../../ui/PointMenu.tsx';
import { PointMenu } from '../../../ui/PointMenu.tsx';
import { pointUnder } from '../../../ui/pointUnder.ts';
import { openCard, pressByCompetency, UNGROUPED } from '../model/asked.ts';
import { askEveryone, everyoneSet } from '../model/fill.ts';
import type { MenuDoes, MenuLine } from '../model/menu.ts';
import { besideOf, menuOf } from '../model/menu.ts';
import { askTakeBack, takenBack } from '../model/returning.ts';
import css from './AssignmentCard.module.css';
import type { PageShared } from './pageContext.ts';
import { usePage } from './pageContext.ts';

/** A card's ⋯: everything else there is to do with the work. */
export function CardMenu({ id, title }: { readonly id: AssessmentId; readonly title: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<Point | null>(null);
  const label = `More for ${title}`;
  return (
    <>
      <button
        ref={button}
        type="button"
        className={css['more']}
        data-more={id}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={at !== null}
        onClick={({ currentTarget }) => setAt(pointUnder(currentTarget))}
      >
        <Icon name="more" />
      </button>
      {at && <Lines id={id} label={label} at={at} opener={button} onClose={() => setAt(null)} />}
    </>
  );
}

type IconName = Parameters<typeof Icon>[0]['name'];
const ICONS: Readonly<Record<MenuDoes, IconName>> = {
  assign: 'assign',
  results: 'results',
  print: 'print',
  viewAs: 'observe',
  changeGroups: 'people',
  workWall: 'wall',
  addWork: 'plus',
  byCompetencies: 'grade',
  byRubric: 'rubric',
  checklists: 'checklist',
  levelWords: 'rubric',
  everyone: 'everyone',
  edit: 'edit',
  duplicate: 'copy',
  copy: 'arrowRight',
  moveUp: 'arrowUp',
  moveDown: 'arrowDown',
  moveTo: 'folder',
  unassign: 'unassign',
  takeBack: 'undo',
  delete: 'trash',
};
/** A line in a list beside another: a level has its colour, and a module only its name. */
const inList = ({ level, ...line }: MenuLine) => (level ? { ...line, icon: <LevelDot level={level} /> } : line);

/** Read as it opens. */
function Lines(props: {
  readonly id: AssessmentId;
  readonly label: string;
  readonly at: Point;
  readonly opener: { readonly current: HTMLElement | null };
  readonly onClose: () => void;
}) {
  const { classId, asked, isNarrowed } = usePage();
  const choose = useChoose(props.id, props.opener);
  const [groups] = useState(() => menuOf(classId, props.id, asked, isNarrowed));
  const all = groups.flat().flatMap(line => [line, ...(line.lines ?? []).flat()]);
  const toLine = ({ lines, ...line }: MenuLine) => ({
    ...line,
    icon: ICONS[line.does],
    ...(lines && { lines: lines.map(group => group.map(inList)) }),
  });
  return (
    <PointMenu
      label={props.label}
      at={props.at}
      groups={groups.map(group => group.map(toLine))}
      isByKey
      onChoose={chosen => {
        const line = all.find(({ id }) => id === chosen);
        // The keyboard is back on ⋯ before a box opens, so it comes back there as the box closes.
        flushSync(props.onClose);
        props.opener.current?.focus({ preventScroll: true });
        if (line) choose(line);
      }}
      onClose={props.onClose}
    />
  );
}

/** The keyboard goes on to the card after it, or the one before. */
async function deleteCard(page: PageShared, id: AssessmentId, opener: HTMLElement | null): Promise<void> {
  const own = opener?.closest('[data-work]');
  const beside = own?.nextElementSibling ?? own?.previousElementSibling;
  if (await page.deleteWork(id)) beside?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
}

/** What each line does. */
function useChoose(id: AssessmentId, opener: { readonly current: HTMLElement | null }) {
  const page = usePage();
  const { classId, ways, tell, ask, change } = page;
  const everyone = async (key: number) => {
    const question = askEveryone(classId, id, key);
    const isYes = await ask({ ...question, yes: question.yes || 'OK' });
    if (isYes && question.yes) tell(everyoneSet(classId, id, key));
  };
  const takeBack = async () => {
    const question = askTakeBack(classId, id);
    if (question && (await ask(question))) takenBack(classId, id);
  };
  const move = (by: -1 | 1) => {
    const beside = besideOf(classId, id, by);
    if (beside) moveWorkBeside(classId, id, beside, by > 0);
  };
  /** As the student picked in the class list, or the first. */
  const viewAs = async () => {
    const student = page.asked.student ?? readStudents(classId, 'lastName')[0]?.id;
    if (student && opener.current) await openPreview(classId, student, opener.current, { work: id });
  };
  const does: Readonly<Record<MenuDoes, (at: string) => void>> = {
    assign: () => void assignDrafts(classId, [id]),
    results: () => opener.current && page.openResults(id, opener.current),
    print: () => page.openPrint(id),
    viewAs: () => void viewAs().catch(reportError),
    changeGroups: () => page.changeGroups(id),
    workWall: () => page.openWall(id),
    addWork: () => ways.go(ways.addWorkPage(id)),
    byCompetencies: () => change(was => pressByCompetency(openCard(was, id), id)),
    byRubric: () => change(was => pressByCompetency(was, id)),
    checklists: () => hideChecklists(!hidesChecklists()),
    levelWords: () => setLevelWords(readLevelWords() === 'show' ? 'hide' : 'show'),
    everyone: at => void everyone(Number(at)).catch(reportError),
    edit: () => ways.go(ways.editPage(id)),
    duplicate: () => {
      const copy = duplicateWork(classId, id);
      if (copy) change(was => openCard(was, copy));
    },
    copy: () => ways.go(ways.copyPage(id)),
    moveUp: () => move(-1),
    moveDown: () => move(1),
    moveTo: at => moveWorkTo(classId, [id], at === UNGROUPED ? null : toModuleId(at)),
    unassign: () => void unassign(classId, id),
    takeBack: () => void takeBack().catch(reportError),
    delete: () => void deleteCard(page, id, opener.current).catch(reportError),
  };
  return (line: MenuLine) => does[line.does](line.id.slice(line.id.indexOf(':') + 1));
}
