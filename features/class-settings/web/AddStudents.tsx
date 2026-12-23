import { Card } from '../../../ui/Card.tsx';
import css from './AddStudents.module.css';

/** The two ways to add students. TEMPORARY until 2027-06-30: they open today's page (`today`), until Import Roster's
    screens and Add Student's form are here. */
export const AddButtons = ({ today }: { readonly today: string }) => (
  <div className={css['buttons']}>
    <a className={css['import']} href={today}>
      Import Roster
    </a>
    <a className={css['add']} href={today}>
      Add Student
    </a>
  </div>
);

/** A class with no students yet. */
export const AddStudents = ({ today }: { readonly today: string }) => (
  <Card title="Add Your Students">
    <p>A class list from MyEducation BC goes in as it is, and so does any spreadsheet saved as CSV.</p>
    <AddButtons today={today} />
    <a
      className={css['link']}
      href={new URL('/help/get-a-class-list-from-myeducation-bc', today).href}
      target="_blank"
      rel="noopener"
    >
      Get a Class List From MyEducation BC
    </a>
  </Card>
);
