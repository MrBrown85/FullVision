// Demo Mode's stand-in as the tests' server. It has one teacher, so it is never asked who may see what.
import { demoServer } from '../../layer/demo/server.ts';
import { fineClock } from './fine-clock.mjs';

const rooms = new Map();
const owners = new Map();
const demo = demoServer({
  now: fineClock,
  classIds: () => [...rooms.keys()],
  classOf: id => rooms.get(id),
  isOwn: id => [...owners.values()].includes(id),
});
/** Sent and answered as text, as over the internet. */
const asText = value => JSON.parse(JSON.stringify(value));

const NOW = () => new Date().toISOString();

export const server = {
  start: () => () => undefined,
  addTeacher: async () => undefined,
  async addClass({ id, owner, ada, ben, adaPerson, benPerson, rubric, method, results, box, lab, quiz, competency }) {
    const things = [
      { thing: 'class', id, fields: { name: 'Science 8' } },
      { thing: 'competency', id: competency, fields: { name: 'Planning' } },
      { thing: 'person', id: adaPerson, fields: { firstName: 'Ada' } },
      { thing: 'person', id: benPerson, fields: { firstName: 'Ben' } },
      { thing: 'student', id: ada, fields: { person: adaPerson } },
      { thing: 'student', id: ben, fields: { person: benPerson } },
      { thing: 'rubric', id: rubric, fields: { name: 'Lab' } },
      { thing: 'criterion', id: method, fields: { rubric, name: 'Method' } },
      { thing: 'criterion', id: results, fields: { rubric, name: 'Results', position: 1 } },
      { thing: 'checkbox', id: box, fields: { criterion: method, level: 3, label: 'Labels every step' } },
      { thing: 'assessment', id: lab, fields: { title: 'Lab 1', scoring: 'levels', rubric } },
      { thing: 'assessment', id: quiz, fields: { title: 'Quiz 1', scoring: 'points', outOf: 10 } },
    ];
    owners.set(id, owner);
    rooms.set(id, { things });
  },
  /** Work a student sends: one page, already stored. */
  addHandin: async (room, { id, file, student, version = 1, work = room.lab, writing = null }) =>
    demo.take(room.id, [
      { thing: 'handin', id, fields: { student, work, version, writing, isByStudent: true } },
      {
        thing: 'file',
        id: file,
        fields: {
          handin: id,
          kind: 'page',
          type: 'image/jpeg',
          bytes: 9,
          sha256: 'b'.repeat(64),
          isByStudent: true,
          arrivedAt: NOW(),
        },
      },
    ]),
  addTry: async (room, { id, student, place, answers }) =>
    demo.take(room.id, [
      {
        thing: 'try',
        id,
        fields: { student, work: room.quiz, place, answers, fixes: {}, startedAt: NOW(), sentAt: NOW() },
      },
    ]),
  addTeam: async (room, { id, work, code, members }) => {
    const joined = members.map(student => ({ student, joined: NOW(), left: null, by: null }));
    const fields = { work, code, startedBy: members[0], members: joined, needsOk: false, askedAt: NOW() };
    return demo.take(room.id, [{ thing: 'team', id, fields }]);
  },
  signIn: async () => undefined,
  addReply: async (room, { id, form, student, answers }) =>
    demo.take(room.id, [{ thing: 'reply', id, fields: { form, student, answers, sentAt: NOW() } }]),
  addFeedback: async (room, { id, student, work, question }) =>
    demo.take(room.id, [
      { thing: 'feedback', id, fields: { student, work, question, makesSense: false, sentAt: NOW() } },
    ]),
  see: async (room, { bulletin, student, reaction = null }) => demo.see(room.id, { bulletin, student, reaction }),
  readers: async (_person, classId, ids) => asText(await demo.readers(classId, ids)),
  starterUses: async person =>
    asText(demo.starterUses([...owners].flatMap(([id, owner]) => (owner === person ? [id] : [])))),
  /** What a student's page may read of all this. */
  studentReads: async (room, student) => asText(demo.studentReads(room.id, student)),
  /** What a student may see of one piece of their work. */
  studentHas: async (room, student, work) => asText(demo.studentHas(room.id, student, work)),
  door: () => demo.door,
  pages: async (_person, classId, ids) => asText(await demo.pages(classId, ids)),
  /** How big the stored file is. */
  fileOf: async (room, id) => (await demo.stored(`${room.id}/${id}`))?.size,
  async exchange(person, sent) {
    if (!owners.has(sent.classId)) owners.set(sent.classId, person);
    return asText(await demo.exchange(asText(sent)));
  },
  classes: async person => asText(await demo.classes()).filter(({ id }) => owners.get(id) === person),
};
