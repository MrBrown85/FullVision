// A line of the class's in its box, with its menu, for the Mac (web/ClassLineFact.tsx, web/LineMenu.tsx).
import { readCourseName, readSharedStep } from '../../../data-api/commentFacts.ts';
import type { ClassLineKind, LineMenu } from '../model/classLines.ts';
import { hasLine, languageMenu, supportMenu } from '../model/classLines.ts';
import { aboutLine, lineForClass, lineIn, linesHead, onlyFor } from '../model/composed.ts';
import type { Desk } from '../model/desk.ts';
import type { Fact } from '../model/facts.ts';
import { LABELS } from '../model/labels.ts';
import { menuTip } from '../model/lineWords.ts';
import { mayUseLine } from '../model/moreBoxes.ts';

interface LinePicked {
  readonly id: string;
  readonly text: string;
  readonly isOn: boolean;
  readonly isUsed: boolean;
  /** "In use · fits Significance" */
  readonly about: string;
}

interface LineMenuDrawn {
  /** "+ Support Line" */
  readonly name: string;
  readonly tip: string;
  readonly useFor: string;
  readonly onlyFor: string;
  readonly head: string;
  readonly label: string;
  readonly isLeftOut: boolean;
  readonly choices: readonly LinePicked[];
}

export interface ClassLineDrawn {
  readonly kind: ClassLineKind;
  readonly canSay: boolean;
  /** "Change", or "+ Closing Sentence for the Class". '' for one picked from a menu. */
  readonly change: string;
  readonly label: string;
  /** The next step the class shares, shown as the closing sentence is written. */
  readonly shared: string;
  readonly sharedBy: string;
  readonly menu: LineMenuDrawn | null;
}

function menuOf(desk: Desk, kind: 'support' | 'language'): LineMenuDrawn {
  const menu: LineMenu = kind === 'support' ? supportMenu(desk) : languageMenu(desk);
  const name = kind === 'support' ? 'Support Line' : 'Language Goal';
  const course = readCourseName(desk.place.classId);
  const first = desk.facts.first || desk.facts.name;
  return {
    name: menu.choices.some(({ isUsed }) => isUsed) ? name : `+ ${name}`,
    tip: menuTip(desk, kind, menu),
    useFor: `${LABELS.useFor} ${first}`,
    onlyFor: onlyFor(first),
    head: linesHead(kind, course),
    label: lineIn(name, course),
    isLeftOut: menu.isLeftOut,
    choices: menu.choices.map(choice => {
      const { id, text, isOn, isUsed } = choice;
      return { id, text, isOn, isUsed, about: aboutLine(choice) };
    }),
  };
}

export function classLineOf(desk: Desk, fact: Fact, kind: ClassLineKind): ClassLineDrawn {
  const { classId, report } = desk.place;
  const isTyped = kind === 'closing' || kind === 'late';
  const shared = kind === 'closing' ? readSharedStep(classId, String(report)) : null;
  return {
    kind,
    canSay: mayUseLine(desk, kind) && !hasLine(desk, kind),
    change: isTyped ? (fact.quote ? LABELS.change : lineForClass(fact.name)) : '',
    label: lineIn(fact.name, readCourseName(classId)),
    shared: shared?.text ?? '',
    sharedBy: shared?.count ?? '',
    menu: kind === 'support' || kind === 'language' ? menuOf(desk, kind) : null,
  };
}
