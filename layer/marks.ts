// Marks as a screen gives them. A press answers at once: what could not be given is named, and the rest is given. One
// press is one change and one step to undo, however many students it reaches.
import { backFrom } from './back.ts';
import type { Back, BackNeeds } from './back.ts';
import { markKey } from './change.ts';
import { GroupPress } from './group.ts';
import type { ClassId } from './ids.ts';
import { isWithheld, refusal } from './limits.ts';
import type { Give, Refusal } from './limits.ts';
import { Press } from './press.ts';
import { Steps } from './steps.ts';
import type { Step } from './steps.ts';
import type { Cell, Work } from './work.ts';

interface Given {
  readonly refused: readonly Refusal[];
  /** Null: a teacher would see nothing different. */
  readonly change: string | null;
}

type Row = Pick<Extract<Give, { part: 'level' }>, 'criterion' | 'competency'>;

interface Marks {
  give(classId: ClassId, gives: readonly Give[]): Given;
  /** The same for blank cells only: it writes over nobody's mark. */
  fill(classId: ClassId, gives: readonly Give[]): Given;
  /** Score: the score, levels and row comments. Everything: the status, Overall Comment and Note for the Report too. */
  clear(classId: ClassId, cells: readonly Cell[], what: 'score' | 'everything'): Given;
  /** Graded Separately, or back to the group's grade: the whole work, or one row of it. */
  separate(classId: ClassId, cell: Cell, isApart: boolean, row?: Row): Given;
  /** The way back from the changes one press made, asked for as it ends. `cell`: the one it was for. */
  backFrom(classId: ClassId, changes: readonly string[], cell: Cell | null): Back;
  /** `since`: an answer of beginUndo. */
  undo(classId: ClassId, since?: number): Step | null;
  redo(classId: ClassId, since?: number): Step | null;
  /** For a page over another, which undoes only what was done in it. */
  beginUndo(): number;
}

const WORDS = new Set(['comment', 'note', 'line', 'beyond', 'own']);
const NOT_SCORES = new Set(['status', 'comment', 'note']);

/** The comment box a press was typed in, when that is all it was. */
function boxOf([give, ...more]: readonly Give[]): string | null {
  if (!give || more.length || !WORDS.has(give.part)) return null;
  const row = 'criterion' in give || 'competency' in give ? (give.criterion ?? give.competency) : '';
  return [markKey(give), give.part, row, ('whose' in give && give.whose) || ''].join('/');
}

const cellOf = ({ student, work }: Cell): Cell => ({ student, work });

class OpenMarks implements Marks {
  readonly #needs: BackNeeds;
  readonly #steps: Steps;

  constructor(needs: BackNeeds) {
    const { changes } = needs;
    this.#needs = needs;
    this.#steps = new Steps(
      ({ classId, cells: [cell, ...more] }, ids) => this.backFrom(classId, ids, more.length ? null : (cell ?? null)),
      (classId, cell) => isWithheld(changes.read(classId, markKey(cell))),
    );
  }

  backFrom = (classId: ClassId, ids: readonly string[], cell: Cell | null): Back =>
    backFrom(this.#needs, { classId, ids, cell });

  give(classId: ClassId, gives: readonly Give[]): Given {
    const made = { isScore: gives.some(give => !NOT_SCORES.has(give.part)), box: boxOf(gives) };
    return this.#press(classId, gives, made, (give, { group, work, press }) => {
      const why = refusal(give, work, press.read(give));
      if (why) return why;
      if ('whose' in give) {
        const { whose, ...edit } = give;
        group.give(edit, whose);
      } else group.give(give);
      // Whoever is Missing or Excused has no day to write it.
      const hasDay = give.part === 'status' && press.read(give).parts['writeOn/'] !== undefined;
      if (hasDay && isWithheld(press.read(give))) press.put({ ...cellOf(give), part: 'writeOn', put: null });
      return null;
    });
  }

  fill(classId: ClassId, gives: readonly Give[]): Given {
    return this.#press(classId, gives, { isScore: true, box: null }, (give, { group, work, press }) => {
      const why = refusal(give, work, press.read(give));
      if (!why) group.fill(give);
      return why;
    });
  }

  clear(classId: ClassId, cells: readonly Cell[], what: 'score' | 'everything'): Given {
    return this.#press(classId, cells, { isScore: true, box: null }, (_cell, { group }) => {
      group.clear(what === 'score' ? 'cleared' : 'cleared_all');
      return null;
    });
  }

  separate(classId: ClassId, cell: Cell, isApart: boolean, row: Row = {}): Given {
    return this.#press(classId, [cell], { isScore: false, box: null }, (_cell, { group }) => {
      if (isApart) group.leave(row);
      else group.rejoin(row);
      return null;
    });
  }

  undo = (classId: ClassId, since = 0): Step | null => this.#steps.undo(classId, since);
  redo = (classId: ClassId, since = 0): Step | null => this.#steps.redo(classId, since);
  beginUndo = (): number => this.#steps.begin();

  /** Runs `act` for each cell whose work and student are here, and makes one change of it all. */
  #press<T extends Cell>(
    classId: ClassId,
    asked: readonly T[],
    made: Pick<Step, 'isScore' | 'box'>,
    act: (one: T, at: { group: GroupPress; work: Work; press: Press }) => Refusal['why'] | null,
  ): Given {
    const { changes, workOf, isOnRoster } = this.#needs;
    const press = new Press(key => changes.read(classId, key));
    const refused = asked.flatMap(one => {
      const cell = { student: one.student, work: one.work };
      const work = isOnRoster(classId, cell.student) ? workOf(classId, cell.work) : null;
      const group = work && new GroupPress(press, work, cell, student => isOnRoster(classId, student));
      const why = group ? act(one, { group, work, press }) : 'not here';
      return why ? [{ ...cell, why }] : [];
    });
    if (!press.edits.length) return { refused, change: null };
    const make = () => changes.add(classId, press.edits);
    const cells = asked.map(({ student, work }) => ({ student, work }));
    if (press.hasMoved) return { refused, change: this.#steps.add({ ...made, classId, cells }, make) };
    make();
    return { refused, change: null };
  }
}

export const openMarks = (needs: BackNeeds): Marks => new OpenMarks(needs);
