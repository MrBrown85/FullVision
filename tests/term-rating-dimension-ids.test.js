/**
 * A term rating's `dimensions` name sections, inside the payload (the server move, step 1, item A2).
 *
 * Before: window.v2.saveTermRating passed each section id through unchecked, and the outbox only looks at a save's
 * top-level parameters, so a rating of a section added offline reached the database naming a local id (rule 6).
 * Now a section whose own save waits holds the rating and is re-keyed in the stored payload when it lands; one this
 * page knows by an old id goes by its server id; any other local id is left out.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { CID, ENR, SEC, UUID, openClass, setOnline, signIn, stored } from './helpers/signed-in-class.js';

let s;
let STD; // a standard added offline: its section and its tag share this id
let n = 0;
beforeEach(async () => {
  n += 1;
  STD = 'stdDIMS' + n;
  s = signIn();
  await openClass(s.fake);
});
afterEach(() => s.signOut());

function addStandard() {
  const map = structuredClone(getLearningMap(CID));
  const subject = map.subjects[0].id;
  map.sections.push({
    id: STD,
    subject,
    name: 'Questioning',
    shortName: 'Questioning',
    tags: [{ id: STD, label: 'Ask', subject, name: 'Ask', shortName: 'Ask' }],
  });
  saveLearningMap(CID, map);
}
const rate = ids =>
  window.v2.saveTermRating(ENR, 1, { dimensions: ids.map((sectionId, i) => ({ sectionId, rating: i + 1 })) });
const sections = payload => payload.p_payload.dimensions.map(d => d.section_id);

describe('a rating of a section added offline', () => {
  it('waits on the section, and its stored payload is re-keyed when the section lands', async () => {
    setOnline(false);
    addStandard();
    await settle();
    rate([STD, SEC]);
    await settle();
    expect(stored('save_term_rating')[0].blocked_on).toEqual([STD]);
    expect(sections(stored('save_term_rating')[0].payload)).toEqual([STD, SEC]);

    // The section lands; the rating's own send fails once, so it is still stored.
    s.fake.failNext('save_term_rating', 1);
    await s.sendAll();
    const sectionId = s.fake.calls.find(c => c.name === 'upsert_tag').params.p_section_id;
    expect(sectionId).toMatch(UUID);
    const waiting = stored('save_term_rating')[0];
    expect(sections(waiting.payload)).toEqual([sectionId, SEC]);
    expect(waiting.blocked_on || []).toEqual([]);

    await s.sendAll();
    await s.sendAll();
    const sent = s.callsTo('save_term_rating');
    sent.forEach(p => expect(sections(p)).toEqual([sectionId, SEC]));
    expect(sent[sent.length - 1].p_payload.dimensions.map(d => d.rating)).toEqual([1, 2]);
    expect(s.fake.calls.findIndex(c => c.name === 'save_term_rating')).toBeGreaterThan(
      s.fake.calls.findIndex(c => c.name === 'upsert_section'),
    );
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
  });

  it('a section this page still knows by its old id is sent by its server id', async () => {
    setOnline(false);
    addStandard();
    await settle();
    await s.sendAll();
    const sectionId = s.fake.calls.find(c => c.name === 'upsert_tag').params.p_section_id;
    // A report drawn before the section landed still holds the old id.
    rate([STD]);
    await settle();
    await s.sendAll();
    expect(s.callsTo('save_term_rating').map(sections)).toEqual([[sectionId]]);
  });

  it('a local id nothing is waiting to save is left out, and the rest is sent', async () => {
    rate(['secNOWHERE', SEC]);
    await settle();
    await s.sendAll();
    const sent = s.callsTo('save_term_rating');
    expect(sent).toHaveLength(1);
    expect(sent[0].p_payload.dimensions).toEqual([{ section_id: SEC, rating: 2 }]);
  });

  it('no rating leaves with a local id, whatever it was given', async () => {
    setOnline(false);
    addStandard();
    await settle();
    rate([STD, 'secNOWHERE', SEC]);
    rate(['secNOWHERE']);
    await settle();
    await s.sendAll();
    await s.sendAll();
    const all = s.callsTo('save_term_rating').flatMap(sections);
    expect(all.length).toBeGreaterThan(0);
    all.forEach(id => expect(id).toMatch(UUID));
  });
});
