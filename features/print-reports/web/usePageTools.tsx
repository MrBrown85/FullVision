import type { ReactNode, RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { keepOnDevice, readDevice } from '../../../data-api/devicePrefs.ts';
import { undoKey } from '../../../ui/undoKey.ts';
import type { PartKey, WordedKey } from '../model/partList.ts';
import { wordedKey } from '../model/partList.ts';
import { nameOf } from '../model/setup.ts';
import type { OnPage } from './onPage.ts';
import { ChooseWork } from './ChooseWork.tsx';
import type { Comments } from './useComments.ts';
import type { Elsewhere } from './useForms.tsx';
import { useForms } from './useForms.tsx';
import { addPart, partOf, usePageActs } from './usePageActs.ts';
import type { PrintReportsPage } from './usePrintReports.ts';
import { useRowDrag } from './useRowDrag.ts';
import { useRowMenu } from './useRowMenu.tsx';
import type { Soon } from './useSoon.ts';
import { flash, useSoon } from './useSoon.ts';
import { useTyping, useWording } from './useWords.ts';
import { WordsBox } from './WordsBox.tsx';

type Pane = RefObject<HTMLDivElement | null>;

export interface PageTools {
  /** What can be done on the page. Null in Everyone, and with nobody on screen. */
  readonly onPage: OnPage | null;
  /** The menus and boxes it opens. */
  readonly boxes: ReactNode;
  /** Choose Assessments is open, and says for itself what was changed. */
  readonly isInBox: boolean;
  /** The first time words are typed over from the panel. */
  readonly hasTip: boolean;
  readonly closeTip: () => void;
  readonly choose: () => void;
  readonly closeChoosing: () => void;
  readonly editWords: (key: PartKey) => void;
  readonly add: (key: PartKey) => void;
  readonly find: (key: PartKey | 'feedback') => void;
  /** Tints a part while the pointer is on its line in the panel. */
  readonly light: (key: PartKey | 'feedback' | null) => void;
}

const foundIn = (pane: Pane, key: PartKey | 'feedback') =>
  pane.current?.querySelectorAll(key === 'feedback' ? '[data-kind="feedback"]' : partOf(key)) ?? [];

function light(pane: Pane, key: PartKey | 'feedback' | null): void {
  for (const at of pane.current?.querySelectorAll('[data-lit]') ?? []) at.removeAttribute('data-lit');
  if (key) for (const at of foundIn(pane, key)) at.setAttribute('data-lit', '');
}

/** Everything a teacher can do to the report on the page itself. */
export function usePageTools(
  page: PrintReportsPage,
  comments: Comments,
  pane: Pane,
  say: (words: string) => void,
  elsewhere: Elsewhere | null = null,
): PageTools {
  const { shown, view } = page;
  const soon = useSoon(pane);
  const wording = useWording(page, soon);
  const typing = useTyping(wording, soon);
  const drag = useRowDrag(pane, wording);
  const forms = useForms(page, elsewhere);
  const { menu, openMenu } = useRowMenu(wording, typing, forms, soon);
  const [isChoosing, setIsChoosing] = useState(false);
  const acts = usePageActs(page, soon, say, () => setIsChoosing(true));
  const words = useWordsFromPanel(page, soon);
  useUndoKey(page, say);
  const onPage = view === 'one' && shown ? { ...acts, ...typing, ...drag, openMenu, comments, student: shown } : null;
  return {
    onPage,
    boxes: (
      <>
        {menu}
        {forms.box}
        {isChoosing && shown && !elsewhere && (
          <ChooseWork page={page} student={shown} onClose={() => setIsChoosing(false)} />
        )}
        {words.inBox && <WordsBox page={page} of={words.inBox} wording={wording} onClose={words.close} />}
      </>
    ),
    isInBox: isChoosing,
    hasTip: words.hasTip && onPage !== null,
    closeTip: words.closeTip,
    choose: () => setIsChoosing(true),
    closeChoosing: () => setIsChoosing(false),
    editWords: words.edit,
    add: key => addPart(page, key, soon, say),
    find: key => {
      const found = foundIn(pane, key);
      if (!found.length && key !== 'feedback' && shown)
        say(`${nameOf(key, page.kind)} prints nothing for ${shown.shortName}.`);
      found[0]?.scrollIntoView({ block: 'center' });
      flash(found);
    },
    light: key => light(pane, key),
  };
}

/** Edit Questions, from the panel: on the page, or in a box for a class with no students. */
function useWordsFromPanel(page: PrintReportsPage, soon: Soon) {
  const [inBox, setInBox] = useState<WordedKey | null>(null);
  const [hasTip, setHasTip] = useState(false);
  return {
    inBox,
    close: () => setInBox(null),
    hasTip,
    closeTip: () => setHasTip(false),
    edit: (key: PartKey) => {
      const of = wordedKey(key);
      if (!of) return;
      if (!page.shown) return setInBox(of);
      page.setView('one');
      soon({ find: `[data-words-at="${of}|statement.0"], [data-words-at="${of}|fields.0"]` });
      if (readDevice('fv-one-words-tip') === '1') return;
      keepOnDevice('fv-one-words-tip', '1');
      setHasTip(true);
    },
  };
}

/** A part or a line being dragged to another place. */
const DRAGGED = '[data-mark="held"]';
const TYPING = 'input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"], [role="menu"]';

/** ⌘Z takes back the last change to the setup, except where it has its usual work. */
function useUndoKey(page: PrintReportsPage, say: (words: string) => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || undoKey(event) !== 'undo') return;
    if (event.target instanceof Element && event.target.closest(TYPING)) return;
    if (document.querySelector(`[role="dialog"], [role="alertdialog"], [role="menu"], ${DRAGGED}`)) return;
    const words = page.undoLast();
    if (words === null) return;
    event.preventDefault();
    say(`Undid: ${words}`);
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
