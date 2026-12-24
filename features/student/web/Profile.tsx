import type { StudentFigures } from '../../../data-api/studentPage.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import type { InWords, Profile as Shown } from '../model/profile.ts';
import { readProfile } from '../model/profile.ts';
import { Bubble } from './Bubble.tsx';
import { CoreSelf } from './CoreSelf.tsx';
import { FeedbackSaid } from './FeedbackSaid.tsx';
import { Goals } from './Goals.tsx';
import css from './Profile.module.css';
import { Reflections } from './Reflections.tsx';
import { SeesLearning } from './SeesLearning.tsx';
import type { ProfileView } from './useProfileView.ts';
import { useWays } from './ways.ts';

/** Who the student is, in their own words, and what they are working toward. */
export function Profile({ view, sent }: { readonly view: ProfileView; readonly sent: StudentFigures['sent'] }) {
  const { classId, studentId, shortName } = useWays();
  const hasAnswers = sent.answers === 'here';
  const shown = view.isNoteShown ? 'uncovered' : '';
  const profile = useDoor(() => readProfile(classId, studentId, hasAnswers ? 'here' : '', shown));
  // A question that waits for an answer comes first.
  const said = (place: 'first' | 'last') => (
    <FeedbackSaid place={place} view={view} hasSent={sent.feedback === 'here'} />
  );
  return (
    <div className={css['profile']}>
      <div className={css['who']}>
        <Who who={profile.who} />
        <PrivateNote note={profile.note} isKnown={hasAnswers} onToggle={view.toggleNote} />
      </div>
      {said('first')}
      <div className={css['pair']}>
        <Words words={profile.words} />
        <Goals />
      </div>
      <SeesLearning />
      <CoreSelf key={studentId} view={view} hasAnswers={hasAnswers} />
      <Learns profile={profile} />
      {said('last')}
      <Reflections reflections={profile.reflections} isKnown={hasAnswers} />
      <p className={css['foot']}>
        {shortName}’s own words and your private note never appear on the Overview or in Full Screen.
      </p>
    </div>
  );
}

const Who = ({ who }: Pick<Shown, 'who'>) => (
  <div className={css['card']}>
    <StudentPicture initials={who.initials} colour={who.colour} isLarge />
    <div>
      <h2>{who.name}</h2>
      <p>{who.about}</p>
      {who.sayName.length > 0 && (
        <p>
          {LABELS.sayIt}{' '}
          {who.sayName.map(({ text, isLoud }, at) => (isLoud ? <b key={at}>{text}</b> : <span key={at}>{text}</span>))}
        </p>
      )}
      {who.answered && <p>{who.answered}</p>}
    </div>
  </div>
);

/** What the student wrote to the teacher. It waits for Show: they may be looking at the screen together. */
function PrivateNote(props: {
  readonly note: Shown['note'];
  readonly isKnown: boolean;
  readonly onToggle: () => void;
}) {
  const { shortName } = useWays();
  const { note } = props;
  return (
    <div className={css['note']}>
      <h3>
        <Icon name="lock" /> {LABELS.privateNote}
      </h3>
      {note.has ? (
        <p className={css['noteWords']}>
          <PrivateWords name={shortName} text={note.text} isCovered={note.isCovered} onToggle={props.onToggle} />
        </p>
      ) : (
        props.isKnown && <p>{shortName} hasn’t left you a note. A note comes from the About Me questionnaire.</p>
      )}
    </div>
  );
}

function Words({ words }: { readonly words: InWords }) {
  const { shortName, settingsPage } = useWays();
  const { state, day, answers } = words;
  return (
    <section className={css['section']}>
      <h3>In {shortName}’s Words</h3>
      {state === 'off' && (
        <p>
          {LABELS.aboutOff} <a href={settingsPage('questionnaires')}>{LABELS.settingsReflect}</a>.
        </p>
      )}
      {state === 'waiting' && <p>{shortName} hasn’t answered About Me yet.</p>}
      {day && <p>From the About Me questionnaire, {day}.</p>}
      {state === 'blank' && <p>{LABELS.noAnswers}</p>}
      {answers.map(({ question, answer }) => (
        <figure key={question}>
          <figcaption>{question}</figcaption>
          <Bubble>{answer}</Bubble>
        </figure>
      ))}
    </section>
  );
}

function Learns({ profile }: { readonly profile: Shown }) {
  const { shortName, showTab } = useWays();
  return (
    <section className={css['section']}>
      <h3>How {shortName} Learns</h3>
      <p>
        {profile.learnsFrom}{' '}
        <button type="button" className={css['link']} onClick={() => showTab('evidence')}>
          {LABELS.seeObservations}
        </button>
      </p>
      <div className={css['groups']}>
        {profile.learns.map(({ name, tags }) => (
          <div key={name}>
            <h4>{name}</h4>
            <ul>
              {tags.map(tag => (
                <li key={tag.name} data-seen={tag.isSeen || undefined}>
                  {tag.name} <b>{tag.times}</b>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
