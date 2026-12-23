import { Card } from '../../../ui/Card.tsx';
import css from './StudentsTab.module.css';

/** A class with no students yet. `today` is where they are added; null for a teacher who can't. */
export function AddStudents({ today }: { readonly today: string | null }) {
  if (!today) return <p className={css['note']}>No students in this class yet.</p>;
  return (
    <Card title="Add Your Students">
      {/* TEMPORARY until 2027-06-30: a place to drop the file, and Add Student's form, take the links' places. */}
      <p>A class list from MyEducation BC goes in as it is, and so does any spreadsheet saved as CSV.</p>
      <div className={css['ways']}>
        <a className={css['import']} href={today}>
          Import Roster
        </a>
        <a className={css['add']} href={today}>
          Add Student
        </a>
      </div>
      <h3>Get the List From MyEducation BC</h3>
      <ol className={css['steps']}>
        <li>
          In MyEd, open <strong>Gradebook</strong> and choose this class.
        </li>
        <li>
          Choose <strong>Roster</strong> on the left.
        </li>
        <li>
          For birthdays and student numbers, choose your <strong>FullVision</strong> field set above the list.
        </li>
        <li>
          Select the printer icon, then <strong>CSV</strong>. It goes to your Downloads folder.
        </li>
      </ol>
      <a
        className={css['link']}
        href={new URL('/help/get-a-class-list-from-myeducation-bc', today).href}
        target="_blank"
        rel="noopener"
      >
        Show Me With Pictures
      </a>
    </Card>
  );
}
