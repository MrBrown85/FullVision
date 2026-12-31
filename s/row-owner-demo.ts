// @ts-check
/* row-owner-demo.ts: Demo Mode's sample of whose each row is (G5; s/row-owner.ts). Opened as #demo-card-split, the
   sample class gains one returned pair piece, Jigsaw, as the board draws it: Notes and Highlights marked for each
   student, the Simulation marked once for Cece and her partner. Its row_owner is worked out on the device from a
   sample collab_config by the server's own rule (RowOwner.ownerOf), so the page reads it exactly as it reads the
   server's. Every other demo, and Cece's second class, is as it was.

   s/app.ts passes its Demo Mode `page` answer through page(reply, demo). */
/** The part of a page answer this reads and adds to. */
interface DemoPageReply {
  ok?: unknown;
  student?: { enrollment_id?: unknown } | null;
  rubrics?: unknown[];
  assessments?: unknown[];
}

export const RowOwnerDemo = (function () {
  'use strict';

  const PIECE = 'demo-jigsaw';
  const RUBRIC = 'demo-rubric-jigsaw';
  // Row ids in the server's shape (uuids), so the sample goes through the same rule as a real piece.
  const NOTES = 'd5000000-0000-4000-8000-000000000001';
  const SIMULATION = 'd5000000-0000-4000-8000-000000000002';

  /**
   *@returns YYYY-MM-DD, `days` from today on this device
   */
  function day(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function criterion(id: string, name: string, words: string[]) {
    const c: Record<string, string | number | string[]> = {
      id: id,
      name: name,
      weight: 1,
      tag_ids: ['demo-com'],
      checks: [],
    };
    words.forEach(function (w, i) {
      c['level_' + (i + 1) + '_value'] = i + 1;
      c['level_' + (i + 1) + '_descriptor'] = w;
    });
    return c;
  }

  function rubric() {
    return {
      id: RUBRIC,
      name: 'Jigsaw',
      style: 'simple',
      criteria: [
        criterion(NOTES, 'Notes and Highlights', [
          'Notes a few points from the reading.',
          'Notes the main points, with some gaps.',
          'Notes every main point and highlights the evidence for each.',
          'Notes every main point, highlights the evidence and links it to the other readings.',
        ]),
        criterion(SIMULATION, 'Simulation', [
          'Takes part in the simulation.',
          'Plays a role, with help to stay in it.',
          'Plays the role through, using what the group learned.',
          'Plays the role through and helps the group decide what to do next.',
        ]),
      ],
    };
  }

  /** The sample piece as the server sends it, its grade returned yesterday.
   *  @param me the sample student's enrollment id */
  function piece(me: string) {
    const level = { value: 3, modifier: 0, comment: null, beyond: null };
    const criteria: Record<string, typeof level> = {};
    criteria[NOTES] = level;
    criteria[SIMULATION] = level;
    // Cece and her partner, as the teacher's Pairs: the notes marked for each, the simulation for the pair.
    const config = { pairs: [[me, 'demo-partner']], eachStudent: [NOTES], apart: {} };
    const owner = window.RowOwner.ownerOf(config, 'pairs', me, 'proficiency');
    const a = {
      id: PIECE,
      title: 'Jigsaw',
      date: day(-6),
      due_date: day(-3),
      created_at: day(-6) + 'T16:00:00+00:00',
      score_mode: 'proficiency',
      max_points: null,
      weight: 1,
      rubric_id: RUBRIC,
      tag_ids: ['demo-com'],
      description: 'Read your part, teach it to your group, then run the simulation together.',
      module_name: 'Unit 1: Cells',
      category_name: 'Projects',
      core_competencies: [],
      resources: [],
      status: null,
      returned_at: day(-1) + 'T20:15:00Z',
      updated_at: null,
      seen_at: null,
      grade: { v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: criteria, checks: [] },
      previous: null,
    };
    return owner ? Object.assign(a, { row_owner: owner }) : a;
  }

  /** Demo Mode's `page` answer, with the sample pair piece added under #demo-card-split.
   * @param demo s/app.ts's Demo Mode state */
  function page<R extends DemoPageReply | null | undefined>(reply: R, demo: { hash?: unknown } | null | undefined): R {
    if (!demo || !/^demo-card-split$/i.test(String(demo.hash || ''))) return reply;
    if (!reply || reply.ok !== true || !window.RowOwner) return reply;
    const me = reply.student && reply.student.enrollment_id;
    // Cece's first class only: her second class (demo-cece-hum) has no rubric work.
    if (typeof me !== 'string' || me === 'demo-cece-hum') return reply;
    return Object.assign({}, reply, {
      rubrics: (reply.rubrics || []).concat([rubric()]),
      assessments: ([piece(me)] as unknown[]).concat(reply.assessments || []),
    });
  }

  return { page: page, PIECE: PIECE };
})();

window.RowOwnerDemo = RowOwnerDemo; // bridge until the classic files that read it import it
