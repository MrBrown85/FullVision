type Spot = 'top' | 'low';
type Part = Element | null | undefined;

const isBox = (part: Element) => part.matches('textarea, input:not([type="checkbox"])');
const messageIn = (told: HTMLElement) => told.querySelector<HTMLElement>('[role="alert"]');

/** Puts the message at this spot, and says whether the part is under it there. */
function covers(told: HTMLElement, said: HTMLElement, at: Spot, part: Part): boolean {
  if (!part || !told.parentElement?.contains(part)) return false;
  told.dataset['at'] = at;
  // Where it comes to rest: it rises as it comes.
  const end = told.getBoundingClientRect().bottom - parseFloat(getComputedStyle(said).bottom);
  const { top, bottom } = part.getBoundingClientRect();
  return top < end && bottom > end - said.offsetHeight;
}

/** The first spot clear of both. If neither is, the box being typed in comes first. */
function settle(told: HTMLElement, said: HTMLElement, spots: readonly [Spot, Spot], levels: Part): void {
  const typed = document.activeElement;
  const box = typed && isBox(typed) ? typed : null;
  const free = spots.filter(at => !covers(told, said, at, box));
  told.dataset['at'] = free.find(at => !covers(told, said, at, levels)) ?? free[0] ?? spots[0];
}

/** Keeps the message off the box being typed in and the levels just pressed. `told` is what it is placed by, and its
    `data-at` says where (Grader.module.css): the message is never drawn again, so Undo keeps the keyboard and its time.
    With work showing it is over the end of the work. With none it is at the top of the grading, or over the foot when one
    of those is under it at the top. It stays where it appeared until one of them is typed in or pressed under it. */
export function placeTold(told: HTMLElement): () => void {
  let levels: Part = null;
  const appear = () => {
    const said = messageIn(told);
    if (!said) return;
    told.dataset['at'] = 'work';
    const work = told.closest('[data-with-work]') && told.parentElement?.previousElementSibling;
    if (!work || work.clientHeight < 2 * said.offsetHeight) settle(told, said, ['top', 'low'], levels);
  };
  const stepOff = (part: Part) => {
    const [said, at] = [messageIn(told), told.dataset['at']];
    if (said && (at === 'top' || at === 'low') && covers(told, said, at, part))
      settle(told, said, at === 'top' ? ['top', 'low'] : ['low', 'top'], levels);
  };
  /** Before the press is answered, which may be with a message. */
  const onUse = (event: Event) => {
    const { target } = event;
    if (!(target instanceof Element) || !told.parentElement?.contains(target)) return;
    if (event.type === 'input') return isBox(target) ? stepOff(target) : undefined;
    let level: Part = target.closest('[data-one-press]');
    if (event instanceof KeyboardEvent) {
      const isKey = event.key.length === 1 && !event.metaKey && !event.ctrlKey && !isBox(target);
      level = isKey ? target.closest('[data-keys="card"]')?.querySelector('[data-one-press]') : null;
    }
    if (!level) return;
    levels = level.parentElement;
    stepOff(levels);
  };
  const uses = ['click', 'keydown', 'input'];
  uses.forEach(use => window.addEventListener(use, onUse, { capture: true }));
  told.addEventListener('told', appear);
  appear();
  return () => {
    uses.forEach(use => window.removeEventListener(use, onUse, { capture: true }));
    told.removeEventListener('told', appear);
  };
}
