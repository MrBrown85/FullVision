import { Card } from '../../../ui/Card.tsx';
import { LABELS } from '../model/labels.ts';
import css from './AddStudents.module.css';

/** The two ways to add students. TEMPORARY until 2027-06-30: they open today's page (`today`), until Import Roster's
    screens and Add Student's form are here. */
export const AddButtons = ({ today }: { readonly today: string }) => (
  <div className={css['buttons']}>
    <a className={css['import']} href={today}>
      {LABELS.importRoster}
    </a>
    <a className={css['add']} href={today}>
      {LABELS.addStudent}
    </a>
  </div>
);

/** A class with no students yet. */
export const AddStudents = ({ today }: { readonly today: string }) => (
  <Card title={LABELS.addYourStudents}>
    <p>{LABELS.aboutLists}</p>
    <AddButtons today={today} />
    <a
      className={css['link']}
      href={new URL('/help/get-a-class-list-from-myeducation-bc', today).href}
      target="_blank"
      rel="noopener"
    >
      {LABELS.getList}
    </a>
  </Card>
);
