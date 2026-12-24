import parts from './Parts.module.css';

/** What is wrong, beside what it is about. */
export const Problem = ({ words }: { readonly words: string | undefined }) =>
  words ? (
    <p role="alert" className={parts['problem']}>
      {words}
    </p>
  ) : null;
