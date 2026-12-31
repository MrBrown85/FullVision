import { useLayoutEffect, useRef, useState } from 'react';
import hidden from '../../../ui/Hidden.module.css';
import { inWords } from '../model/inWords.ts';
import css from './GoesTo.module.css';
import { useWidth } from './useSize.ts';

/** How many of the names fit on the line, whole. The rest are behind "+ 2 More", or with room for none, "8 Students". */
function useFit(names: readonly string[]) {
  const line = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const width = useWidth(line);
  const [fits, setFits] = useState({ count: names.length, end: 0 });
  const said = names.join('|');
  useLayoutEffect(() => {
    if (!line.current || !more.current) return;
    const forMore = more.current.offsetWidth;
    // Each name keeps its place when it is hidden, so what is measured never changes with the answer.
    const ends = [...line.current.querySelectorAll<HTMLElement>('[data-name]')].map(
      each => each.offsetLeft + each.offsetWidth,
    );
    const room = line.current.clientWidth;
    const isWhole = (ends.at(-1) ?? 0) <= room + 1;
    const count = isWhole ? ends.length : ends.filter(end => end + forMore <= room).length;
    setFits({ count, end: ends[count - 1] ?? 0 });
  }, [said, width]);
  return { line, more, ...fits };
}

/** Under a group's name: the students its grade goes to. One line, as tall for everyone, so nothing under it moves. */
export function GoesTo({ names, onMore }: { readonly names: readonly string[]; readonly onMore: () => void }) {
  const { line, more, count, end } = useFit(names);
  const rest = names.length - count;
  const all = inWords(names);
  return (
    <div ref={line} className={css['line']} title={all}>
      <span className={hidden['heard']}>{all}</span>
      {names.map((name, at) => (
        <span
          key={name}
          aria-hidden
          data-name
          data-off={at >= count || undefined}
          data-last={at === count - 1 || undefined}
        >
          {name}
        </span>
      ))}
      <button
        ref={more}
        type="button"
        className={css['more']}
        style={{ left: end }}
        data-off={!rest || undefined}
        data-alone={!count || undefined}
        disabled={!rest}
        onClick={onMore}
      >
        {count ? `+ ${rest || names.length} More` : `${rest} ${rest === 1 ? 'Student' : 'Students'}`}
      </button>
    </div>
  );
}
