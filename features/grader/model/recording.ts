// A recording's card in the Grader: its parts, who speaks and for how long, what is new in it, and for a group of any size,
// the part playing and Who Spoke. Nobody is ranked: people come in the group's own order.
import type { SoundPartId, StudentId } from '../../../data-api/ids.ts';
import type { FirstSending, Recording, RecordingPart, RecordingPerson } from '../../../data-api/recordings.ts';
import { clock } from '../../../data-api/recordings.ts';
import { LABELS } from './labels.ts';
import type { PartStands } from './moments.ts';
import { lengthOf, standsNow, startOf } from './moments.ts';

/** A part on the strip over the waveform. */
interface SoundStripPart {
  readonly id: SoundPartId;
  /** Of the whole length, from 0 to 1: how wide it is. */
  readonly share: number;
  /** "1 · What Plates Are · 0:11 · Redone", less where there is little room. */
  readonly name: string;
  readonly who: string;
  /** Its speaker's own colour. '' where a recording sent again shows what changed. */
  readonly colour: string;
  readonly stands: PartStands | null;
}

/** One bar of the waveform. */
interface Bar {
  /** Out of 100. */
  readonly height: number;
  /** Its speaker's, with two or more people. '' for the app's blue. */
  readonly colour: string;
}

/** Someone's talk time. */
export interface TalkTime {
  readonly id: StudentId;
  readonly name: string;
  readonly initials: string;
  readonly colour: string;
  readonly soft: string;
  /** "3 Parts · 4:28", or "Hasn’t Recorded · 0:00". */
  readonly note: string;
  readonly time: string;
  /** Of the longest talker's time, from 0 to 1. */
  readonly share: number;
}

/** One of All 11 Parts. */
interface ListedPart {
  readonly id: SoundPartId;
  readonly number: number;
  readonly name: string;
  readonly who: string;
  readonly time: string;
  readonly colour: string;
  /** Over the waveform while it plays: "Part 4 of 11 · Interview, Part 1". */
  readonly title: string;
  readonly speakers: readonly StudentId[];
}

/** First Time, or Sent Again. */
interface Sending {
  readonly isFirst: boolean;
  readonly name: string;
}

interface SentAgain {
  readonly versions: readonly Sending[];
  /** "Play What Changed · 1:50", and the part it starts at. */
  readonly changed: string;
  readonly from: SoundPartId | null;
  /** "Your Comments From Dec 1". */
  readonly earlier: string;
}

/** A time under the waveform. */
interface TimeTick {
  /** Of the whole length, from 0 to 1. */
  readonly at: number;
  readonly words: string;
}

export interface RecordingCard {
  readonly parts: readonly RecordingPart[];
  readonly length: number;
  readonly total: string;
  readonly strip: readonly SoundStripPart[];
  readonly bars: readonly Bar[];
  readonly people: readonly TalkTime[];
  /** Over 6 parts or 2 people: the list of parts, in place of the strip. */
  readonly list: readonly ListedPart[] | null;
  /** Times to write under the waveform. */
  readonly ticks: readonly TimeTick[];
  readonly again: SentAgain | null;
}

const BARS = 140;
/** With less of the length than this a part drops its time, and its speaker's last name. */
const [NARROW, SMALL] = [0.12, 0.2];

const firstWord = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/** First names, whole where two share one. */
function shortNames(people: readonly RecordingPerson[]): ReadonlyMap<StudentId, string> {
  const isShared = ({ name }: RecordingPerson) =>
    people.filter(one => firstWord(one.name) === firstWord(name)).length > 1;
  return new Map(people.map(person => [person.id, isShared(person) ? person.name : firstWord(person.name)]));
}

const labelOf = ({ name }: RecordingPart, place: number): string => name || `Part ${place + 1}`;
const joined = (words: readonly string[]): string => words.filter(Boolean).join(' · ');

const colourOf = ({ speakers }: RecordingPart, people: readonly RecordingPerson[]): RecordingPerson | undefined =>
  people.find(({ id }) => id === speakers[0]) ?? people[0];

const STANDS: Readonly<Record<PartStands, string>> = { same: '', redone: LABELS.redone, added: LABELS.added };

function stripOf(parts: readonly RecordingPart[], people: readonly RecordingPerson[], first: FirstSending | null) {
  const [total, stands] = [lengthOf(parts) || 1, first && standsNow(first.parts, parts)];
  return parts.map((part, i) => {
    const share = part.length / total;
    const names = people.filter(({ id }) => part.speakers.includes(id)).map(({ name }) => name);
    const is = stands?.[i] ?? null;
    const same = is === 'same' ? (share < SMALL ? LABELS.sameShort : LABELS.same) : '';
    const who = share < SMALL ? firstWord(names[0] ?? '') : names.join(' and ');
    return {
      id: part.id,
      share,
      name: joined([
        part.name ? `${i + 1} · ${part.name}` : labelOf(part, i),
        share < NARROW ? '' : clock(part.length),
        is ? STANDS[is] : '',
      ]),
      who: joined([who, same]),
      colour: is ? '' : (colourOf(part, people)?.soft ?? ''),
      stands: is,
    };
  });
}

/** The loudest of each of `count` stretches, over the parts one after another. */
export function barsOf(
  parts: readonly RecordingPart[],
  people: readonly RecordingPerson[],
  count: number,
): readonly Bar[] {
  const total = lengthOf(parts);
  return Array.from({ length: count }, (_each, i) => {
    const [from, to] = [(i / count) * total, ((i + 1) / count) * total];
    const place = Math.max(
      0,
      parts.findIndex((_part, at) => from < startOf(parts, at + 1)),
    );
    const part = parts[place];
    if (!part?.loudness.length) return { height: 8, colour: '' };
    const { loudness, length } = part;
    const step = (time: number) => ((time - startOf(parts, place)) / length) * loudness.length;
    const start = Math.min(loudness.length - 1, Math.floor(step(from)));
    const heard = loudness.slice(start, Math.max(start + 1, Math.ceil(step(to))));
    return { height: Math.max(4, ...heard), colour: people.length > 1 ? (colourOf(part, people)?.solid ?? '') : '' };
  });
}

/** Each person's: a part with two speakers is half each one's. */
function talkOf(parts: readonly RecordingPart[], people: readonly RecordingPerson[]): readonly TalkTime[] {
  const talked = people.map(({ id }) => {
    const mine = parts.filter(({ speakers }) => speakers.includes(id));
    return { count: mine.length, time: mine.reduce((sum, { length, speakers }) => sum + length / speakers.length, 0) };
  });
  const most = Math.max(1, ...talked.map(({ time }) => time));
  return people.map(({ id, name, initials, solid, soft }, i) => {
    const { count, time } = talked[i] ?? { count: 0, time: 0 };
    const said = count ? `${count} ${count === 1 ? 'Part' : 'Parts'}` : LABELS.notRecorded;
    return {
      id,
      name,
      initials,
      colour: solid,
      soft,
      note: joined([said, clock(time)]),
      time: clock(time),
      share: time / most,
    };
  });
}

function listOf(parts: readonly RecordingPart[], people: readonly RecordingPerson[]): readonly ListedPart[] {
  const names = shortNames(people);
  return parts.map((part, i) => ({
    id: part.id,
    number: i + 1,
    name: labelOf(part, i),
    who: part.speakers
      .map(id => names.get(id) ?? '')
      .filter(Boolean)
      .join(', '),
    time: clock(part.length),
    colour: colourOf(part, people)?.solid ?? '',
    title: joined([`Part ${i + 1} of ${parts.length}`, part.name]),
    speakers: part.speakers,
  }));
}

const EVEN = 6;

function ticksOf(parts: readonly RecordingPart[], isMany: boolean): RecordingCard['ticks'] {
  const total = lengthOf(parts);
  const at = isMany
    ? Array.from({ length: EVEN }, (_each, i) => (total * i) / (EVEN - 1))
    : [...parts.map((_part, i) => startOf(parts, i)), total];
  return at.map(time => ({ at: total ? time / total : 0, words: clock(time) }));
}

function againOf({ parts }: Recording, first: FirstSending): SentAgain {
  const stands = standsNow(first.parts, parts);
  const changed = parts.filter((_part, i) => stands[i] !== 'same');
  return {
    versions: [
      { isFirst: true, name: joined([LABELS.firstTime, first.day]) },
      { isFirst: false, name: joined([LABELS.sentAgain, first.againDay]) },
    ],
    changed: joined([LABELS.playChanged, clock(lengthOf(changed))]),
    from: changed[0]?.id ?? null,
    earlier: `Your Comments From ${first.day || 'the First Time'}`,
  };
}

/** Null for a link, which has no sound here. `isFirst`: the one sent the first time, to look back at. */
export function recordingCard(recording: Recording, isFirst = false): RecordingCard | null {
  const { people, first } = recording;
  const parts = (isFirst && first?.parts) || recording.parts;
  if (!parts.length) return null;
  const isMany = parts.length > 6 || people.length > 2;
  return {
    parts,
    length: lengthOf(parts),
    total: isFirst ? clock(lengthOf(parts)) : recording.length,
    strip: isMany ? [] : stripOf(parts, people, isFirst ? null : first),
    bars: barsOf(parts, people, BARS),
    people: people.length > 1 ? talkOf(parts, people) : [],
    list: isMany ? listOf(parts, people) : null,
    ticks: ticksOf(parts, isMany),
    again: first && againOf(recording, first),
  };
}

/** The first part added since the teacher first opened it. `seen` is null before that. */
export function partAdded(parts: readonly RecordingPart[], seen: readonly SoundPartId[] | null) {
  const place = seen ? parts.findIndex(({ id }) => !seen.includes(id)) : -1;
  const part = parts[place];
  if (!part) return null;
  const name = `Part ${place + 1}`;
  return { id: part.id, words: `${name} was added after you started grading.`, play: `Play ${name}` };
}

/** "Recording · 0:22 · 2 Parts", "Link", or both. */
export function recordingLine({ parts, link, length }: Recording): string {
  const count = `${parts.length} ${parts.length === 1 ? 'Part' : 'Parts'}`;
  return joined([...(parts.length ? [LABELS.recording, length, count] : []), link ? LABELS.sentLink : '']);
}

/** Under a group's rubric: "Fatima and Sam haven’t recorded a part." '' once everyone has. */
export function notRecorded({ parts, people }: Recording): string {
  const names = shortNames(people);
  const missing = people.filter(({ id }) => !parts.some(({ speakers }) => speakers.includes(id)));
  const said = missing.map(({ id }) => names.get(id) ?? '');
  if (!said.length || !parts.length) return '';
  const all = said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1) ?? ''}` : (said[0] ?? '');
  return `${all} ${said.length > 1 ? 'haven’t' : 'hasn’t'} recorded a part.`;
}

/** What a link shows. A press opens it only when it is a web address. */
export function linkShown(url: string): { readonly site: string; readonly opens: string } {
  const site = /^https?:\/\/(?:www\.)?([^/?#:@]+)(?=[/?#:]|$)/i.exec(url)?.[1];
  return { site: site ?? url, opens: site ? url : '' };
}
