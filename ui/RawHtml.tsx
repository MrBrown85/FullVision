import { useLayoutEffect, useRef } from 'react';

/** What a page's own HTML never has, and what could run or load something. */
const NEVER = 'script, iframe, object, embed, link, base, form, meta, svg use';
const RUNS = /^(on|srcdoc$|formaction$)/i;
const isLink = (name: string, value: string) =>
  /^(href|src|xlink:href)$/i.test(name) && !/^(data:image\/|#)/i.test(value);

/** The one place HTML that is already made goes on the screen: a printed copy, kept as it went home. It stands apart from
 * the page, in styles of its own, and nothing in it can run. `finish` puts in what an old copy is missing. */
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
    for (const at of made.content.querySelectorAll(NEVER)) at.remove();
    for (const at of made.content.querySelectorAll('*'))
      for (const name of at.getAttributeNames())
        if (RUNS.test(name) || isLink(name, at.getAttribute(name) ?? '')) at.removeAttribute(name);
    finish?.(made.content);
    const style = document.createElement('style');
    style.textContent = looks;
    root.replaceChildren(style, made.content);
  }, [html, looks, finish]);
  return <div ref={host} />;
}
