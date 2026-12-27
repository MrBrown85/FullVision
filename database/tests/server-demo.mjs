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
  async addClass({ id, owner, ada, ben, method, results, box, lab, quiz, competency }) {
    const things = [
      { thing: 'class', id, fields: { name: 'Science 8' } },
      { thing: 'competency', id: competency, fields: { name: 'Planning' } },
    ];
    owners.set(id, owner);
    rooms.set(id, { things, ids: new Set([ada, ben, method, results, box, lab, quiz]), readings: new Set() });
  },
  addStudent: async (room, place) => void rooms.get(room.id).ids.add(place),
  removeStudent: async (room, place) => void rooms.get(room.id).ids.delete(place),
  async exchange(person, sent) {
    if (!owners.has(sent.classId)) owners.set(sent.classId, person);
    return asText(await demo.exchange(asText(sent)));
  },
  classes: async person => asText(await demo.classes()).filter(({ id }) => owners.get(id) === person),
};
