import { useLayoutEffect, useRef } from 'react';
import { keepReport } from './keptHtml.ts';
import css from './RawHtml.module.css';

/** The one place HTML that is already made goes on the screen: a printed copy, kept as it went home. It stands apart from
 * the page, in styles of its own, and holds only what a printed report is made of (keptHtml.ts), so nothing in it can load,
 * run or lead anywhere. `finish` puts in what an old copy is missing. */
export function RawHtml(props: {
  readonly html: string;
  /** The styles it wears. */
  readonly looks: string;
  readonly finish?: (at: ParentNode) => void;
}) {
  const { html, looks, finish } = props;
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!host.current) return;
    const root = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' });
    const made = document.createElement('template');
    made.innerHTML = html;
    keepReport(made.content);
    finish?.(made.content);
    const style = document.createElement('style');
    style.textContent = looks;
    root.replaceChildren(style, made.content);
  }, [html, looks, finish]);
  return <div ref={host} className={css['apart']} />;
}
