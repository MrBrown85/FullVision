import css from './Designations.module.css';

/** The Designation Tags beside a student's name. Each says in full what it is under the pointer. */
export function Designations({ of }: { readonly of: readonly { readonly code: string; readonly words: string }[] }) {
  return of.map(({ code, words }) => (
    <span key={code} className={css['tag']} title={words}>
      {code}
    </span>
  ));
}
