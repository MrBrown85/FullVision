// The class's competencies, and what is set or written on one for a student, as today's app would have kept them (to-today.js).
import { isSame } from './small.js';

const of = (whole, kind) => (whole?.things ?? []).filter(({ thing, goneAt }) => thing === kind && !goneAt);
const inPlace = rows => [...rows].sort((one, other) => (one.fields.position ?? 0) - (other.fields.position ?? 0));

/** @param {object} at a class's own names @param {object} now @param {object | undefined} was */
export function patchMap(at, now, was) {
  if (!['course', 'folder', 'competency'].every(kind => isSame(of(now, kind), of(was, kind)))) writeMap(at, now);
  patchProgress(at, now, was);
}

function writeMap(at, now) {
  const map = at.read('learningmap', { _flatVersion: 2, _customized: true, _version: 1 });
  const found = (list, id) => (list ?? []).find(each => each.id === id);
  const named = (kind, list, more = () => ({})) =>
    inPlace(of(now, kind)).map(({ id, fields }, position) => ({
      ...found(list, id),
      id,
      name: fields.name,
      color: fields.colour,
      ...(kind === 'folder' && { sortOrder: position, displayOrder: position }),
      ...more(fields),
    }));
  at.write('learningmap', {
    ...map,
    subjects: named('course', map.subjects),
    competencyGroups: named('folder', map.competencyGroups, ({ isOne }) => ({ countsAsOne: isOne !== false })),
    // One competency is a section of its own, with one tag.
    sections: inPlace(of(now, 'competency')).map(({ id, fields }, position) => {
      const had = map.sections?.find(({ tags }) => found(tags, id));
      const tag = {
        ...found(had?.tags, id),
        id,
        code: fields.code,
        label: fields.name,
        name: fields.name,
        text: fields.words,
        source_text: fields.source ?? undefined,
        bank_id: fields.bankId ?? undefined,
        i_can_statements: fields.iCan,
        color: fields.colour,
        subject: fields.course,
      };
      const place = {
        subject: fields.course,
        color: fields.colour,
        groupId: fields.folder ?? undefined,
        sortOrder: position,
        displayOrder: position,
      };
      return { ...had, id: had?.id ?? id, name: fields.heading ?? fields.name, ...place, tags: [tag] };
    }),
  });
}

function patchProgress(at, now, was) {
  if (isSame(of(now, 'progress'), of(was, 'progress'))) return;
  const all = { goals: {}, reflections: {}, overrides: {} };
  const put = (name, { student, competency }, said) => void ((all[name][student] ??= {})[competency] = said);
  for (const { fields } of of(now, 'progress')) {
    const { goal, said, level } = fields;
    if (goal) put('goals', fields, goal.words);
    if (said) put('reflections', fields, { text: said.words, confidence: said.confidence, date: said.at });
    if (level) put('overrides', fields, { level: level.level, reason: level.reason, date: level.at?.slice(0, 10) });
  }
  for (const [name, by] of Object.entries(all)) at.write(name, by);
}
