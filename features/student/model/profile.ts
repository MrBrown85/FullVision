// The Learner Profile: who the student is, in their own words, and how they learn. Their note to the teacher waits for
// Show, as every private word does: the student, or the class, may be looking at the screen.
import { kept } from '../../../data-api/changes.ts';
import { dayOfMoment } from '../../../data-api/classClock.ts';
import { readClassDetails } from '../../../data-api/classDetails.ts';
import { readClassObservations } from '../../../data-api/classObservations.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readTags } from '../../../data-api/observations.ts';
import type { Reflection, Voice } from '../../../data-api/studentVoice.ts';
import { readVoice } from '../../../data-api/studentVoice.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import { counted, shortDay } from './words.ts';

interface NamePart {
  readonly text: string;
  readonly isLoud: boolean;
}

interface Who {
  readonly name: string;
  readonly initials: string;
  readonly colour: string;
  /** "she/her · Grade 8 · Science 8 · Block A". */
  readonly about: string;
  /** How to say the name, with the loud parts marked. None when not said. */
  readonly sayName: readonly NamePart[];
  /** "Answered About Me Oct 4 · Goal Check-In Nov 2". */
  readonly answered: string;
}

interface NoteToYou {
  readonly has: boolean;
  /** It waits for Show. `text` is '' then. */
  readonly isCovered: boolean;
  readonly text: string;
}

interface AboutAnswer {
  readonly question: string;
  readonly answer: string;
}

export interface InWords {
  /** off: About Me isn't on. waiting: not answered. blank: answered with nothing in it. unknown: it may not have come. */
  readonly state: 'off' | 'waiting' | 'blank' | 'answered' | 'unknown';
  readonly day: string;
  readonly answers: readonly AboutAnswer[];
}

interface TagSeen {
  readonly name: string;
  readonly times: string;
  readonly isSeen: boolean;
}

interface LearnsGroup {
  readonly name: string;
  readonly tags: readonly TagSeen[];
}

export interface ShownReflection extends Reflection {
  /** "Oct 4 · Thinking". */
  readonly about: string;
}

export interface Profile {
  readonly who: Who;
  readonly note: NoteToYou;
  readonly words: InWords;
  /** "Counted from your 5 observations". */
  readonly learnsFrom: string;
  readonly learns: readonly LearnsGroup[];
  readonly reflections: readonly ShownReflection[];
}

/** "HAR-jote": a part written in capitals is the loud one. */
const loudParts = (name: string): Who['sayName'] =>
  name
    .split(/(\s+|-)/)
    .filter(Boolean)
    .map(text => ({ text, isLoud: /^[A-Z]{2,}$/.test(text) }));

function whoOf(classId: ClassId, studentId: StudentId, { about, checkIn }: Voice): Who {
  const student = readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  const details = readClassDetails(classId);
  const when = (words: string, at: string | undefined) => (at ? `${words} ${shortDay(dayOfMoment(classId, at))}` : '');
  const grade = details?.grade ? `Grade ${details.grade}` : '';
  return {
    name: student?.name ?? '',
    initials: student?.initials ?? '',
    colour: student?.colour ?? '',
    about: [student?.pronouns, grade, details?.name, details?.blockLabel].filter(Boolean).join(' · '),
    sayName: loudParts(about?.sayName ?? ''),
    answered: [when(LABELS.answeredAbout, about?.at), when(LABELS.goalCheckIn, checkIn?.at)]
      .filter(Boolean)
      .join(' · '),
  };
}

function wordsOf(classId: ClassId, { isAboutOn, about }: Voice, isKnown: boolean): InWords {
  if (!about) return { state: isKnown ? (isAboutOn ? 'waiting' : 'off') : 'unknown', day: '', answers: [] };
  return {
    state: about.answers.length ? 'answered' : 'blank',
    day: shortDay(dayOfMoment(classId, about.at)),
    answers: about.answers,
  };
}

/** How often each disposition and identity tag is on the teacher's observations of the student. */
function learnsOf(classId: ClassId, studentId: StudentId) {
  const notes = readClassObservations(classId).filter(note => note.studentId === studentId);
  const [learning, relational] = readTags(classId);
  const group = (name: string, from: typeof learning): LearnsGroup => ({
    name,
    tags: (from?.tags ?? []).map(({ id, name: tag }) => {
      const times = notes.filter(({ tags }) => tags.some(each => each.id === id)).length;
      return { name: tag, times: times ? counted(times, 'time') : LABELS.notSeenYet, isSeen: times > 0 };
    }),
  });
  return {
    learnsFrom: `Counted from your ${counted(notes.length, 'observation')}.`,
    learns: [group(LABELS.dispositions, learning), group(LABELS.relational, relational)],
  };
}

/** `answers`: '' unless their answers have come. `uncovered`: the teacher has pressed Show on the note. */
export const readProfile = kept(
  (classId: ClassId, studentId: StudentId, answers: 'here' | '', uncovered: 'uncovered' | ''): Profile => {
    const voice = readVoice(classId, studentId);
    const note = voice.about?.note ?? '';
    return {
      who: whoOf(classId, studentId, voice),
      note: { has: note !== '', isCovered: !uncovered, text: uncovered ? note : '' },
      words: wordsOf(classId, voice, Boolean(answers)),
      ...learnsOf(classId, studentId),
      reflections: voice.reflections.map(each => ({
        ...each,
        about: [shortDay(dayOfMoment(classId, each.at)), each.theme].filter(Boolean).join(' · '),
      })),
    };
  },
);
