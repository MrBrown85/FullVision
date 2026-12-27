// Demo Mode's stand-in as the tests' server. It has one teacher, so it is never asked who may see what.
import { demoServer } from '../../layer/demo/server.ts';

const rooms = new Map();
const demo = demoServer({ now: Date.now, classOf: id => rooms.get(id) });

export const server = {
  start: () => () => undefined,
  addTeacher: async () => undefined,
  async addClass({ id, ada, ben, method, results, box, lab, quiz }) {
    const ids = new Set([ada, ben, method, results, box, lab, quiz]);
    rooms.set(id, { ids, readings: new Set(), isHeld: false });
  },
  addStudent: async (room, place) => void rooms.get(room.id).ids.add(place),
  removeStudent: async (room, place) => void rooms.get(room.id).ids.delete(place),
  setReturns: async (room, when) => void rooms.set(room.id, { ...rooms.get(room.id), isHeld: when === 'on_return' }),
  // Sent and answered as text, as over the internet.
  exchange: async (_person, sent) => JSON.parse(JSON.stringify(await demo.exchange(JSON.parse(JSON.stringify(sent))))),
};
