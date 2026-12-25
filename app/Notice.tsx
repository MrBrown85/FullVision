import css from './Notice.module.css';

/** In place of a page or a tab: what is so, and the way on. */
export function Notice(props: {
  readonly title?: string;
  readonly text: string;
  readonly way: string;
  readonly href: string;
}) {
  return (
    <section className={css['box']}>
      {props.title && <h1 className={css['title']}>{props.title}</h1>}
      <p className={css['text']}>{props.text}</p>
      <a className={css['link']} href={props.href}>
        {props.way}
      </a>
    </section>
  );
}
