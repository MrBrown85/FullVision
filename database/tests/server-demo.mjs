// Demo Mode's stand-in as the tests' server. It has one teacher, so it is never asked who may see what.
import { demoServer } from '../../layer/demo/server.ts';
import { fineClock } from './fine-clock.mjs';

const rooms = new Map();
const owners = new Map();
const demo = demoServer({ now: fineClock, classIds: () => [...rooms.keys()], classOf: id => rooms.get(id) });
/** Sent and answered as text, as over the internet. */
const asText = value => JSON.parse(JSON.stringify(value));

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
  async exchange(person, sent) {
    if (!owners.has(sent.classId)) owners.set(sent.classId, person);
    return asText(await demo.exchange(asText(sent)));
  },
  classes: async person => asText(await demo.classes()).filter(({ id }) => owners.get(id) === person),
};
