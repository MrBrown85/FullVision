import { useEffect, useState } from 'react';
import type { WhoHasSeen } from '../../../data-api/bulletinSeen.ts';
import { whoHasSeen } from '../../../data-api/bulletinSeen.ts';
import { remindOf } from '../../../data-api/bulletinPosts.ts';
import type { Bulletin } from '../../../data-api/bulletins.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import { pausedWords, remindWords, seenHead, stillPicked } from '../model/seen.ts';
import css from './SeenPanel.module.css';

type People = WhoHasSeen['seen'];

/** Asked again whenever the bulletin's own counts change. `undefined` until the first answer. */
function useWho(classId: ClassId, bulletin: Bulletin): WhoHasSeen | null | undefined {
  const [who, setWho] = useState<WhoHasSeen | null>();
  useEffect(() => {
    let isLeft = false;
    whoHasSeen(classId, bulletin.id)
      .then(answer => isLeft || setWho(answer))
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, [classId, bulletin]);
  return who;
}

/** Under a bulletin: who has not seen it, who has, and who gave which reaction. */
export function SeenPanel(props: {
  readonly classId: ClassId;
  readonly bulletin: Bulletin;
  readonly settingsPage: string;
  readonly onProblem: (why: string) => void;
}) {
  const { classId, bulletin } = props;
  const who = useWho(classId, bulletin);
  if (!who) {
    return <div className={css['panel']}>{who === undefined ? LABELS.reading : LABELS.seenFailed}</div>;
  }
  const head = seenHead(who);
  const paused = pausedWords(who.paused);
  return (
    <div className={css['panel']}>
      <div className={css['head']}>
        <b>{head.seen}</b> of {head.all} <span>{head.words}</span>
        <span className={css['bar']} style={{ backgroundSize: `${head.percent}% 100%` }} />
      </div>
      <div className={css['groups']}>
        {who.notSeen.length > 0 && <NotSeen {...props} who={who} />}
        {who.seen.length > 0 && <Group name={LABELS.seen} people={who.seen} />}
      </div>
      {bulletin.reactionsOn && who.reactions.length > 0 && (
        <>
          <h4 className={css['name']}>{LABELS.reactions}</h4>
          <div className={css['groups']}>
            {who.reactions.map(({ emoji, name, by }) => (
              <Group key={name} name={`${emoji} ${name}`} people={by} />
            ))}
          </div>
        </>
      )}
      {(paused || who.withoutCard > 0) && (
        <p className={css['notes']}>
          {paused && <span>{paused}</span>}
          {who.withoutCard > 0 && <a href={props.settingsPage}>{who.withoutCard} Have No Card Yet</a>}
        </p>
      )}
    </div>
  );
}

function Group(props: { readonly name: string; readonly people: People; readonly children?: React.ReactNode }) {
  return (
    <section className={css['group']}>
      <h4 className={css['name']}>
        {props.name} <span className={css['count']}>{props.people.length}</span>
      </h4>
      {props.children ?? (
        <ul className={css['people']}>
          {props.people.map(person => (
            <li key={person.id} className={css['person']}>
              <StudentPicture {...person} isSmall />
              {person.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface NotSeenProps {
  readonly classId: ClassId;
  readonly bulletin: Bulletin;
  readonly who: WhoHasSeen;
  readonly onProblem: (why: string) => void;
}

/** The names picked, and Remind for them. Those who have seen it since are no longer picked. */
function useRemind(props: NotSeenProps) {
  const { classId, bulletin, who, onProblem } = props;
  const [chosen, setChosen] = useState<readonly StudentId[]>([]);
  const [is, setIs] = useState<'idle' | 'busy' | 'done'>('idle');
  const picked = stillPicked(who, chosen);
  const mayPick = who.notSeen.length > 1;
  const pick = (id: StudentId) => {
    setIs('idle');
    setChosen(picked.includes(id) ? picked.filter(each => each !== id) : [...picked, id]);
  };
  const remind = async () => {
    setIs('busy');
    const { isDone, why } = await remindOf(classId, bulletin.id, picked);
    setIs(isDone ? 'done' : 'idle');
    if (isDone) setChosen([]);
    else onProblem(why);
  };
  return { is, picked, mayPick, pick, remind };
}

/** Those who haven't, with Remind for all of them or only the names picked. */
function NotSeen(props: NotSeenProps) {
  const { notSeen } = props.who;
  const { is, picked, mayPick, pick, remind } = useRemind(props);
  return (
    <Group name={LABELS.notSeenYet} people={notSeen}>
      <ul className={css['people']}>
        {notSeen.map(({ id, name, initials, colour }) => (
          <li key={id}>
            <button
              type="button"
              className={css['person']}
              aria-pressed={mayPick ? picked.includes(id) : undefined}
              disabled={!mayPick}
              onClick={() => pick(id)}
            >
              <StudentPicture initials={initials} colour={colour} isSmall />
              {name}
            </button>
          </li>
        ))}
      </ul>
      <div className={css['remind']}>
        <button
          type="button"
          className={css['button']}
          disabled={is === 'busy'}
          onClick={() => void remind().catch(reportError)}
        >
          {remindWords(notSeen.length, picked.length)}
        </button>
        <span role="status">
          {is === 'done' ? LABELS.reminded : `${mayPick ? `${LABELS.pickNames} ` : ''}${LABELS.goesBack}`}
        </span>
      </div>
    </Group>
  );
}
