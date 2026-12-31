// @ts-check
/* team-groups.js — what a Change Groups save does to a piece's groups, worked out with no data
   (docs/plans/audio-submissions-plan.md, "The teams seam"). shared/data-teams.js uses it in Demo Mode; the
   database's change_groups follows the same rules (migrations/2026120103_teams.sql).

   TeamGroups.plan(before, asked, isGraded) → { groups, moved, stayed }
     before    the piece's groups now, lists of student ids
     asked     the groups the teacher set in the dialog; a list of fewer than two is "Not in a Group"
     isGraded  sid → true when grading has started for the student on the piece
     groups    the groups to save: what the teacher asked, except that a graded student stays with the
               students they were with (alone if they were alone), and no student is in two groups
     moved     [{ id, from, to }]: each student whose group-mates changed; from is their index in `before`,
               to their index in `groups`, null for no group
     stayed    [{ id }]: each graded student the teacher tried to move, left where they were

   TeamGroups.joinedParts(before, groups, hasStarted) → [{ group, order }]
     each new group where two or more students who were apart had each started their own work: their parts
     are joined in the group's order, the first student's first. */
(function () {
  'use strict';

  function clean(lists: string[][]): string[][] {
    const seen: Record<string, boolean> = {};
    return (Array.isArray(lists) ? lists : []).map(function (g) {
      return (Array.isArray(g) ? g : []).filter(function (sid) {
        if (typeof sid !== 'string' || !sid || seen[sid]) return false;
        seen[sid] = true;
        return true;
      });
    });
  }

  function indexIn(lists: string[][], sid: string) {
    for (let i = 0; i < lists.length; i++) if (lists[i].indexOf(sid) >= 0) return i;
    return -1;
  }

  /**
   * The others in `sid`'s group of two or more, sorted, as one key.
   **/
  function mates(lists: string[][], sid: string) {
    const i = indexIn(lists, sid);
    if (i < 0 || lists[i].length < 2) return '';
    return lists[i]
      .filter(function (x) {
        return x !== sid;
      })
      .sort()
      .join(',');
  }

  /**
   * Puts a graded student back with the students they were with.
   **/
  function keepGraded(before: string[][], after: string[][], sid: string) {
    after.forEach(function (g) {
      const at = g.indexOf(sid);
      if (at >= 0) g.splice(at, 1);
    });
    const was = indexIn(before, sid);
    const others = was >= 0 ? before[was].filter(x => x !== sid) : [];
    let best = -1;
    let most = 0;
    after.forEach(function (g, i) {
      const n = g.filter(x => others.indexOf(x) >= 0).length;
      if (n > most) {
        most = n;
        best = i;
      }
    });
    if (best >= 0) after[best].push(sid);
    else after.push([sid]);
  }

  function plan(before: string[][], asked: string[][], isGraded: (sid: string) => boolean) {
    const was = clean(before);
    const after = clean(asked);
    const stayed: { id: string }[] = [];
    const everyone: string[] = [];
    was.concat(after).forEach(function (g) {
      g.forEach(function (sid) {
        if (everyone.indexOf(sid) < 0) everyone.push(sid);
      });
    });
    everyone.forEach(function (sid) {
      if (!isGraded(sid) || mates(was, sid) === mates(after, sid)) return;
      keepGraded(was, after, sid);
      stayed.push({ id: sid });
    });
    const groups = after.filter(function (g) {
      return g.length >= 2;
    });
    const moved = everyone
      .filter(function (sid) {
        return mates(was, sid) !== mates(groups, sid);
      })
      .map(function (sid) {
        const from = indexIn(was, sid);
        const to = indexIn(groups, sid);
        return { id: sid, from: from >= 0 && was[from].length >= 2 ? from : null, to: to >= 0 ? to : null };
      });
    return { groups: groups, moved: moved, stayed: stayed };
  }

  function joinedParts(before: string[][], groups: string[][], hasStarted: (sid: string) => boolean) {
    const was = clean(before);
    const out: { group: number; order: string[] }[] = [];
    clean(groups).forEach(function (g, i) {
      const order = g.filter(hasStarted);
      if (order.length < 2) return;
      const apart = order.some(function (sid) {
        const at = indexIn(was, sid);
        return at < 0 || indexIn(was, order[0]) !== at;
      });
      if (apart) out.push({ group: i, order: order });
    });
    return out;
  }

  ((typeof window !== 'undefined' ? window : globalThis) as typeof window).TeamGroups = {
    plan: plan,
    joinedParts: joinedParts,
  };
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
