// @ts-check
/* Restore Class from Backup (docs/DECISIONS.md, "Class backups").

   Download Class Backup (cmDownloadBackup in teacher/dash-class-manager.js)
   writes a class as this device caches it: learningMap.sections[].tags[],
   scores keyed by student, and so on. import_json_restore takes flat server
   rows. This turns one into the other.

   A restore is always a new class. Every id in the backup is replaced with a
   fresh one first (remapBackup), so nothing is written over a class the
   teacher still has, and the same file restores in another account. The
   server reuses a student the teacher already has, matched on student
   number, else on the backup's own student id
   (migrations/20261103_import_json_restore_full_class.sql).

   restoreClassFromBackup writes the new class to this device at once and
   sends one import_json_restore through the outbox, keyed for idempotency,
   so it survives going offline and is applied once. Demo Mode keeps it on
   this device only. */
import { textOf } from './plain-values.ts';

/** A points score's own total: the first entry's that has one, or null for the piece's. */
const ownTotalIn = (entries: { outOf?: string | number | null }[]): number | null =>
  entries.map(entry => Number(entry?.outOf || NaN)).find(total => total > 0 && total <= 100000) ?? null;

function collabModeOf(a: B20CollabSource): 'pairs' | 'groups' | 'none' {
  const mode = a.collaboration || a.collabMode;
  return mode === 'pair' || mode === 'pairs' ? 'pairs' : mode === 'group' || mode === 'groups' ? 'groups' : 'none';
}

const listed = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && id !== '') : [];

/** Who works with whom, and the rows graded for each student. A student no longer in one of its pairs or groups, and a row
    apart that is Each Student, are left out. */
function collabConfigOf(a: B20CollabSource): B20CollabConfig | null {
  const config: B20CollabConfig = {};
  const mode = collabModeOf(a);
  const has = (value: unknown): boolean => Array.isArray(value) && value.length > 0;
  if (has(a.excludedStudents)) config.excludedStudents = a.excludedStudents;
  if (mode === 'none') return config.excludedStudents ? config : null;
  if (has(a.pairs)) config.pairs = a.pairs;
  if (has(a.groups)) config.groups = a.groups;
  if (mode === 'groups' && Number(a.groupCount) > 0) config.groupCount = a.groupCount;
  if (has(a.gradedSeparately)) config.gradedSeparately = a.gradedSeparately;
  if (a.groupGradeAside && Object.keys(a.groupGradeAside).length) config.groupGradeAside = a.groupGradeAside;
  const each = listed(a.eachStudent);
  if (each.length) config.eachStudent = each;
  const grouped = ((mode === 'pairs' ? a.pairs : a.groups) || []).flat();
  const apart = Object.entries(a.apart || {}).flatMap(([student, rows]) => {
    const own = listed(rows).filter(row => !each.includes(row));
    return grouped.includes(student) && own.length ? [[student, own] as const] : [];
  });
  if (apart.length) config.apart = Object.fromEntries(apart);
  return Object.keys(config).length ? config : null;
}

export const FVBackupRestore = (function () {
  'use strict';

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;
  const SENTIMENTS: (string | null | undefined)[] = ['strength', 'growth', 'concern', 'note'];
  const FOLLOW_UP_KINDS: (string | null | undefined)[] = [
    'called_home',
    'spoke_with_student',
    'still_happening',
    'resolved',
  ];
  const REPORTING_BASES: (string | null | undefined)[] = ['grade', 'ie', 'language_goals', 'iep_goals'];
  const CORE_IDS = ['COM', 'COL', 'CT', 'CRT', 'PPI', 'PAR', 'SAR'];
  const HABIT_KEYS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];

  function newUuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function arr<T>(v: T[] | null | undefined): T[] {
    return Array.isArray(v) ? v : [];
  }
  function obj<T>(v: T | null | undefined): T {
    return v && typeof v === 'object' && !Array.isArray(v) ? v : ({} as T);
  }
  function orNull<T>(v: T): T | null {
    return v == null || v === '' ? null : v;
  }
  function num<F>(v: unknown, fallback: F): number | F {
    const n = Number(v);
    return v != null && v !== '' && isFinite(n) ? n : fallback;
  }
  function level14(v: unknown): number | null {
    const n = Number(v);
    return n >= 1 && n <= 4 && Math.floor(n) === n ? n : null;
  }
  // A Six-Point rubric's checkbox level.
  function level16(v: unknown): number | null {
    const n = Number(v);
    return n >= 1 && n <= 6 && Math.floor(n) === n ? n : null;
  }
  function modifierFor(value: number | null, mod: number | null | undefined): number {
    if (typeof normalizeScoreMod === 'function') return normalizeScoreMod(value, mod);
    const m = Number(mod) > 0 ? 1 : Number(mod) < 0 ? -1 : 0;
    if (!m || !level14(value) || (value === 1 && m < 0) || (value === 4 && m > 0)) return 0;
    return m;
  }
  function pointsScored(a: BackupAssessment | null | undefined): boolean {
    const mode = a && (a.scoreMode || a.score_mode);
    return mode === 'points' || mode === 'complete';
  }
  function unlinkedKey(key: string | undefined): boolean {
    return key === 'overall' || key === '';
  }

  /* The file as read: a backup has a course id, a roster and a learning map. */
  function parseBackup(text: string): BackupFile {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error("This file isn't a class backup. Choose the .json file Download Class Backup saved.");
    }
    if (!data || typeof data !== 'object' || !data.course || !Array.isArray(data.students) || !data.learningMap) {
      throw new Error("This file isn't a class backup. Choose the .json file Download Class Backup saved.");
    }
    return data;
  }

  /* Every record id the backup holds, in the order found. */
  function collectIds(backup: BackupFile): string[] {
    const ids: string[] = [];
    function add(id: unknown) {
      if (typeof id === 'string' && id) ids.push(id);
    }
    add(backup.course);
    const lm = obj(backup.learningMap);
    arr(lm.subjects).forEach(function (s) {
      add(s && s.id);
    });
    arr(lm.competencyGroups).forEach(function (g) {
      add(g && g.id);
    });
    arr(lm.sections).forEach(function (sec) {
      add(sec && sec.id);
      arr(sec && sec.tags).forEach(function (t) {
        add(t && t.id);
      });
    });
    arr(backup.students).forEach(function (s) {
      add(s && s.id);
      add(s && s.personId);
    });
    arr(backup.categories).forEach(function (c) {
      add(c && c.id);
    });
    arr(backup.assessments).forEach(function (a) {
      add(a && a.id);
    });
    arr(backup.modules).forEach(function (m) {
      add(m && m.id);
    });
    arr(backup.rubrics).forEach(function (r) {
      add(r && r.id);
      arr(r && r.criteria).forEach(function (c) {
        add(c && c.id);
        arr(c && c.checks).forEach(function (k) {
          add(k && k.id);
        });
      });
    });
    Object.keys(obj(backup.observations)).forEach(function (sid) {
      arr((backup.observations as NonNullable<BackupFile['observations']>)[sid]).forEach(function (ob) {
        add(ob && ob.id);
        arr(ob && ob.followUps).forEach(function (f) {
          add(f && f.id);
        });
      });
    });
    return ids;
  }

  /* The backup with every record id replaced by a fresh UUID, wherever it
     appears: as a value, as an object key, or inside a composite key such
     as 'enrollment:assessment'. Returns { backup, ids } where ids maps old
     to new. The assessment and rubric copy links point into other classes,
     so a restored class starts without them. */
  function remapBackup(backup: BackupFile, makeId: () => string): BackupRemap {
    makeId = makeId || newUuid;
    const ids: Record<string, string> = {};
    collectIds(backup).forEach(function (id) {
      if (!ids[id]) ids[id] = makeId();
    });
    function mapString(s: string): string {
      if (ids[s]) return ids[s];
      if (s.indexOf(':') < 0) return s;
      const parts = s.split(':');
      let changed = false;
      const out = parts.map(function (p) {
        if (ids[p]) {
          changed = true;
          return ids[p];
        }
        return p;
      });
      return changed ? out.join(':') : s;
    }
    function walk(v: unknown): unknown {
      if (typeof v === 'string') return mapString(v);
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') {
        const out: Record<string, unknown> = {};
        Object.keys(v).forEach(function (k) {
          out[mapString(k)] = walk((v as Record<string, unknown>)[k]);
        });
        return out;
      }
      return v;
    }
    const next = walk(backup) as BackupFile;
    arr(next.assessments).forEach(function (a) {
      if (a) delete a.copyGroup;
    });
    arr(next.rubrics).forEach(function (r) {
      if (r) delete r.copyGroup;
    });
    return { backup: next, ids: ids };
  }

  /* The class row a restore makes, in COURSES shape. A backup from before
     Nov 2026 has no `courseInfo`: the class takes the given name and the
     defaults, and the teacher sets its grade and grading style after.

     The calculation method and decay weight are the ones the backup's
     settings hold (`config`), when it holds them: those are what the class
     was graded with on the computer that made the backup (shared/calc.js
     reads the settings first), and what this device grades the restored
     class with. The row took them from `courseInfo` alone, so a backup
     with none sent the server Average 65% while the device showed the real
     method; nothing sends it later, and the class's first load from the
     server moved every grade. */
  function restoredCourse(backup: BackupFile, cid: string, name: string | undefined): BackupCourseRow {
    const info = obj(backup.courseInfo);
    const config = obj(backup.config);
    const method = textOf(config.calcMethod) || textOf(info.calcMethod) || 'average';
    const decay = [config.decayWeight, info.decayWeight]
      .map(function (v) {
        return v == null || v === '' ? NaN : Number(v);
      })
      .filter(function (v) {
        return isFinite(v);
      })[0];
    return {
      id: cid,
      name: textOf(name).trim() || textOf(info.name).trim() || 'Restored Class',
      description: textOf(info.description),
      gradeLevel: textOf(info.gradeLevel),
      color: HEX_COLOR_RE.test(textOf(info.color)) ? info.color : '',
      archived: false,
      displayOrder: 0,
      gradingSystem:
        (['proficiency', 'letter', 'both'] as (string | undefined)[]).indexOf(info.gradingSystem) >= 0
          ? (info.gradingSystem as string)
          : 'proficiency',
      calcMethod: method,
      decayWeight: decay != null ? decay : 0.65,
      timezone: info.timezone || 'America/Vancouver',
      lateWorkPolicy: info.lateWorkPolicy || null,
      block: textOf(info.block).trim().slice(0, 24),
      curriculumTags: arr(info.curriculumTags).slice(),
    };
  }

  /* import_json_restore's payload for a remapped backup and its course row.
     Rows that point at something the backup doesn't hold (a competency
     removed before the backup, a deleted assessment) are left out rather
     than failing the whole restore. */
  function backupToPayload(backup: BackupFile, course: BackupCourseRow): BackupPayload {
    const cid = course.id;
    const config = obj(backup.config);
    const lm = obj(backup.learningMap);
    const p: BackupPayload = {
      courses: [],
      report_configs: [],
      categories: [],
      subjects: [],
      competency_groups: [],
      sections: [],
      tags: [],
      modules: [],
      rubrics: [],
      criteria: [],
      criterion_tags: [],
      criterion_checks: [],
      rubric_tags: [],
      students: [],
      enrollments: [],
      assessments: [],
      assessment_tags: [],
      scores: [],
      tag_scores: [],
      rubric_scores: [],
      rubric_check_scores: [],
      notes: [],
      goals: [],
      reflections: [],
      section_overrides: [],
      custom_tags: [],
      observations: [],
      term_ratings: [],
    };

    const recent = num(config.recentScoreLimit, null);
    p.courses.push({
      id: cid,
      name: course.name,
      grade_level: orNull(course.gradeLevel),
      description: orNull(course.description),
      color: orNull(course.color),
      is_archived: false,
      grading_system: course.gradingSystem,
      calc_method: course.calcMethod,
      decay_weight: course.decayWeight,
      timezone: course.timezone,
      late_work_policy: course.lateWorkPolicy,
      block: orNull(course.block),
      curriculum_tags: course.curriculumTags && course.curriculumTags.length ? course.curriculumTags : null,
      grading_scale: config.gradingScale && typeof config.gradingScale === 'object' ? config.gradingScale : null,
      category_weights:
        config.categoryWeights && typeof config.categoryWeights === 'object' ? config.categoryWeights : null,
      reporting_terms:
        config.reportingTerms && typeof config.reportingTerms === 'object' ? config.reportingTerms : null,
      round_percent: typeof config.roundPercent === 'boolean' ? config.roundPercent : null,
      recent_score_limit: (recent as number) >= 1 && (recent as number) <= 20 ? Math.floor(recent as number) : null,
      level_order: config.levelOrder === 'asc' ? 'asc' : 'desc',
      folders_count_as_one: config.foldersCountAsOne !== false,
      courses_count_equally: config.coursesCountEqually === true,
      // The student page (docs/plans/student-page-build-plan.md): a restored
      // class starts with it off, whatever the backup's class had, as a
      // duplicated class does; its Return Grades choice comes along.
      student_page_enabled: false,
      return_grades:
        config.return_grades === 'on_return' || config.return_grades === 'on_save' ? config.return_grades : null,
    });

    const rc = backup.reportConfig;
    if (rc && typeof rc === 'object' && !Array.isArray(rc)) {
      const blocks = Object.assign({}, rc);
      const preset = blocks._preset || 'standard';
      delete blocks._preset;
      if (Object.keys(blocks).length) p.report_configs.push({ course_id: cid, preset: preset, blocks_config: blocks });
    }

    const categoryIds: Record<string, boolean> = {};
    arr(backup.categories).forEach(function (c, i) {
      if (!c || !c.id) return;
      categoryIds[c.id] = true;
      p.categories.push({
        id: c.id,
        course_id: cid,
        name: textOf(c.name),
        weight: Math.min(100, Math.max(0, num(c.weight, 0))),
        display_order: num(c.displayOrder, i),
        calc_mode: (c.calcMode || c.calc_mode) === 'percent' ? 'percent' : 'points',
      });
    });

    // Learning map: subjects, folders, sections, competencies.
    const subjectIds: Record<string, boolean> = {};
    arr(lm.subjects).forEach(function (s, i) {
      if (!s || !s.id) return;
      subjectIds[s.id] = true;
      p.subjects.push({
        id: s.id,
        course_id: cid,
        name: textOf(s.name),
        display_order: num(s.sortOrder != null ? s.sortOrder : s.displayOrder, i),
        color: orNull(s.color),
      });
    });
    const groupIds: Record<string, boolean> = {};
    arr(lm.competencyGroups).forEach(function (g, i) {
      if (!g || !g.id) return;
      groupIds[g.id] = true;
      p.competency_groups.push({
        id: g.id,
        course_id: cid,
        name: textOf(g.name),
        color: HEX_COLOR_RE.test(textOf(g.color)) ? g.color : null,
        display_order: num(g.sortOrder != null ? g.sortOrder : g.displayOrder, i),
        counts_as_one: g.countsAsOne !== false,
      });
    });
    // A map with sections but no subject (an old local class) gets one.
    const sections = arr(lm.sections).filter(function (sec) {
      return sec && sec.id;
    });
    let fallbackSubject: string | null = null;
    sections.forEach(function (sec) {
      if (subjectIds[sec.subject as string]) return;
      if (!fallbackSubject) {
        fallbackSubject = newUuid();
        subjectIds[fallbackSubject] = true;
        p.subjects.push({ id: fallbackSubject, course_id: cid, name: course.name, display_order: p.subjects.length });
      }
    });
    const sectionIds: Record<string, boolean> = {};
    const tagIds: Record<string, boolean> = {};
    sections.forEach(function (sec, i) {
      sectionIds[sec.id] = true;
      const groupId = sec.groupId || sec.competencyGroupId || null;
      p.sections.push({
        id: sec.id,
        course_id: cid,
        subject_id: subjectIds[sec.subject as string] ? sec.subject : fallbackSubject,
        competency_group_id: groupIds[groupId as string] ? groupId : null,
        name: textOf(sec.name),
        display_order: num(sec.sortOrder != null ? sec.sortOrder : sec.displayOrder, i),
        color: orNull(sec.color),
      });
      arr(sec.tags).forEach(function (t, j) {
        if (!t || !t.id || tagIds[t.id]) return;
        tagIds[t.id] = true;
        p.tags.push({
          id: t.id,
          section_id: sec.id,
          code: orNull(t.code),
          label: textOf(t.label || t.code || sec.name),
          i_can_text: orNull(t.text),
          i_can_statements: arr(t.i_can_statements).map(textOf),
          source_text: orNull(t.source_text),
          bank_id: orNull(t.bank_id),
          display_order: num(t.sortOrder != null ? t.sortOrder : t.displayOrder, j),
        });
      });
    });

    const moduleIds: Record<string, boolean> = {};
    arr(backup.modules).forEach(function (m, i) {
      if (!m || !m.id) return;
      moduleIds[m.id] = true;
      p.modules.push({
        id: m.id,
        course_id: cid,
        name: textOf(m.name),
        color: orNull(m.color),
        display_order: num(m.sortOrder, i),
      });
    });

    const rubricsById: Record<string, Record<string, boolean>> = {};
    const checkIds: Record<string, boolean> = {};
    arr(backup.rubrics).forEach(function (r) {
      if (!r || !r.id) return;
      const criteria: Record<string, boolean> = {};
      rubricsById[r.id] = criteria;
      p.rubrics.push({
        id: r.id,
        course_id: cid,
        name: textOf(r.name || r.title),
        style: (['advanced', 'single_point'] as (string | undefined)[]).indexOf(r.style) >= 0 ? r.style : 'standard',
      });
      // Its own level columns (2026111901_rubric_levels), only when it has them.
      if (Array.isArray(r.scale) && r.scale.length >= 2) p.rubrics[p.rubrics.length - 1].scale = r.scale;
      // The Comment Bank (2026112601): the rubric's overall comments, only when it has any.
      if (arr(r.overallComments).length) p.rubrics[p.rubrics.length - 1].overall_comments = arr(r.overallComments);
      arr(r.tagIds).forEach(function (tid) {
        if (tagIds[tid]) p.rubric_tags.push({ rubric_id: r.id, tag_id: tid });
      });
      const six = Array.isArray(r.scale) && r.scale.length >= 2;
      arr(r.criteria).forEach(function (c, i) {
        if (!c || !c.id) return;
        criteria[c.id] = true;
        const levels = obj(c.levels);
        const values = obj(c.levelValues);
        p.criteria.push({
          id: c.id,
          rubric_id: r.id,
          name: textOf(c.name || c.label),
          level_4_descriptor: orNull(levels[4]),
          level_3_descriptor: orNull(levels[3]),
          level_2_descriptor: orNull(levels[2]),
          level_1_descriptor: orNull(levels[1]),
          level_5_descriptor: six ? orNull(levels[5]) : null,
          level_6_descriptor: six ? orNull(levels[6]) : null,
          level_4_value: num(values[4], 4),
          level_3_value: num(values[3], 3),
          level_2_value: num(values[2], 2),
          level_1_value: num(values[1], 1),
          weight: num(c.weight, 1),
          display_order: num(c.displayOrder, i),
        });
        if (arr(c.comments).length) p.criteria[p.criteria.length - 1].comments = arr(c.comments); // the Comment Bank
        if (c.gradeIndividually === true) p.criteria[p.criteria.length - 1].grade_individually = true; // 2026120207
        arr(c.tagIds).forEach(function (tid) {
          if (tagIds[tid]) p.criterion_tags.push({ criterion_id: c.id, tag_id: tid });
        });
        arr(c.checks).forEach(function (k, j) {
          const checkLevel = k && (six ? level16(k.level) : level14(k.level));
          if (!k || !k.id || !checkLevel) return;
          checkIds[k.id] = true;
          p.criterion_checks.push({
            id: k.id,
            criterion_id: c.id,
            level: checkLevel,
            label: textOf(k.label),
            display_order: num(k.displayOrder, j),
          });
        });
      });
    });

    // Students and their enrolments. `match_id` is the backup's own student
    // record, which the server reuses when it is still the teacher's.
    const enrollmentIds: Record<string, boolean> = {};
    const flags = obj(backup.flags);
    arr(backup.students).forEach(function (s, i) {
      if (!s || !s.id) return;
      enrollmentIds[s.id] = true;
      const personId = s.personId || newUuid();
      p.students.push({
        id: personId,
        match_id: s.originalPersonId || null,
        first_name: textOf(s.firstName),
        last_name: orNull(s.lastName),
        preferred_name: orNull(s.preferred),
        pronouns: orNull(s.pronouns),
        student_number: orNull(textOf(s.studentNumber).trim()),
        email: orNull(s.email),
        date_of_birth: /^\d{4}-\d{2}-\d{2}/.test(textOf(s.dateOfBirth)) ? textOf(s.dateOfBirth).slice(0, 10) : null,
      });
      p.enrollments.push({
        id: s.id,
        student_id: personId,
        course_id: cid,
        designations: arr(s.designations).map(textOf),
        roster_position: num(s.rosterPosition, i + 1),
        is_flagged: !!(flags[s.id] || s.isFlagged),
        enrolled_at: /^\d{4}-\d{2}-\d{2}/.test(textOf(s.enrolledDate)) ? textOf(s.enrolledDate).slice(0, 10) : null,
      });
    });

    const assessmentsById: Record<string, BackupAssessment> = {};
    arr(backup.assessments).forEach(function (a, i) {
      if (!a || !a.id) return;
      assessmentsById[a.id] = a;
      const mode = a.scoreMode || a.score_mode || 'proficiency';
      const categoryId = a.categoryId || a.category_id || null;
      const rubricId = a.rubricId || a.rubric_id || null;
      const moduleId = a.moduleId || null;
      const maxPoints = mode === 'points' ? num(a.maxPoints != null ? a.maxPoints : a.max_points, null) : null;
      p.assessments.push({
        id: a.id,
        course_id: cid,
        category_id: categoryIds[categoryId as string] ? categoryId : null,
        title: textOf(a.title),
        description: orNull(a.description),
        date_assigned: orNull(a.date || a.assigned_at),
        due_date: orNull(a.dueDate || a.due_date),
        score_mode: mode,
        max_points: (maxPoints as number) > 0 ? maxPoints : null,
        weight: Math.max(0, num(a.weight, 1)),
        evidence_type: orNull(a.evidenceType),
        rubric_id: rubricsById[rubricId as string] ? rubricId : null,
        module_id: moduleIds[moduleId as string] ? moduleId : null,
        display_order: num(a.display_order, i),
        collab_mode: collabModeOf(a),
        collab_config: collabConfigOf(a),
        core_competency_ids: arr(a.coreCompetencyIds).filter(function (id) {
          return CORE_IDS.indexOf(id) >= 0;
        }),
      });
      arr(a.tagIds || a.tag_ids).forEach(function (tid) {
        if (tagIds[tid]) p.assessment_tags.push({ assessment_id: a.id, tag_id: tid });
      });
    });

    // Scores. One cache entry per score key: a competency (tag_score), a
    // rubric criterion (rubric_score), or the whole piece (score). The
    // overall comment, Note for the Report and status sit on the score row.
    const statuses = obj(backup.statuses);
    const statusCells: Record<string, string> = {};
    Object.keys(statuses).forEach(function (key) {
      const parts = key.split(':');
      if (['NS', 'EXC', 'LATE'].indexOf(statuses[key]) >= 0 && parts.length === 2) statusCells[key] = statuses[key];
    });
    const cells: Record<string, BackupScoreEntry[]> = {};
    Object.keys(obj(backup.scores)).forEach(function (sid) {
      if (!enrollmentIds[sid]) return;
      arr((backup.scores as NonNullable<BackupFile['scores']>)[sid]).forEach(function (e) {
        if (!e || !assessmentsById[e.assessmentId as string]) return;
        const key = sid + ':' + e.assessmentId;
        (cells[key] = cells[key] || []).push(e);
      });
    });
    Object.keys(statusCells).forEach(function (key) {
      const parts = key.split(':');
      if (enrollmentIds[parts[0]] && assessmentsById[parts[1]] && !cells[key]) cells[key] = [];
    });
    Object.keys(cells).forEach(function (key) {
      const parts = key.split(':');
      const sid = parts[0];
      const a = assessmentsById[parts[1]];
      const entries = cells[key];
      const linked = arr(a.tagIds || a.tag_ids);
      const criteria = rubricsById[(a.rubricId || a.rubric_id) as string] || null;
      const isPoints = pointsScored(a);
      let cellValue: number | null = null;
      let cellMod = 0;
      let comment = '';
      let reportNote = '';
      entries.forEach(function (e) {
        if (!comment && e.note) comment = textOf(e.note);
        if (!reportNote && e.reportNote) reportNote = textOf(e.reportNote).trim().slice(0, 300);
        const value = e.score == null || e.score === '' ? null : Number(e.score);
        if (isPoints) {
          if (cellValue == null && value != null && isFinite(value)) cellValue = value;
          return;
        }
        const lv = level14(value);
        if (criteria) {
          if (!criteria[e.tagId as string] || !lv) return;
          p.rubric_scores.push({
            enrollment_id: sid,
            assessment_id: a.id,
            criterion_id: e.tagId,
            value: lv,
            modifier: Math.sign(Number(e.mod) || 0), // a level above Extending is 4 with 1
            comment: orNull(e.critNote),
            beyond: orNull(e.critBeyond),
            own_comment: orNull(e.critOwn),
          });
        } else if (linked.indexOf(e.tagId as string) >= 0 && tagIds[e.tagId as string]) {
          if (!lv) return;
          p.tag_scores.push({
            enrollment_id: sid,
            assessment_id: a.id,
            tag_id: e.tagId,
            value: lv,
            modifier: modifierFor(lv, e.mod),
            comment: orNull(e.critNote),
          });
        } else if ((unlinkedKey(e.tagId) || !linked.length) && lv && cellValue == null) {
          cellValue = lv;
          cellMod = modifierFor(lv, e.mod);
        }
      });
      const status = statusCells[key] || null;
      if (cellValue == null && !comment && !reportNote && !status) return;
      p.scores.push({
        enrollment_id: sid,
        assessment_id: a.id,
        value: cellValue,
        status: status,
        comment: orNull(comment),
        modifier: isPoints ? 0 : cellMod,
        report_note: orNull(reportNote),
        out_of: isPoints && cellValue != null ? ownTotalIn(entries) : null,
      });
    });

    const ticks = obj(backup.rubricChecks);
    Object.keys(ticks).forEach(function (key) {
      const parts = key.split(':');
      if (!enrollmentIds[parts[0]] || !assessmentsById[parts[1]]) return;
      arr(ticks[key]).forEach(function (checkId) {
        if (checkIds[checkId])
          p.rubric_check_scores.push({ enrollment_id: parts[0], assessment_id: parts[1], check_id: checkId });
      });
    });

    Object.keys(obj(backup.notes)).forEach(function (sid) {
      const body = textOf((backup.notes as NonNullable<BackupFile['notes']>)[sid]).trim();
      if (enrollmentIds[sid] && body) p.notes.push({ enrollment_id: sid, body: body });
    });
    Object.keys(obj(backup.goals)).forEach(function (sid) {
      if (!enrollmentIds[sid]) return;
      Object.keys(obj((backup.goals as NonNullable<BackupFile['goals']>)[sid])).forEach(function (sectionId) {
        const body = textOf((backup.goals as NonNullable<BackupFile['goals']>)[sid][sectionId]).trim();
        if (sectionIds[sectionId] && body) p.goals.push({ enrollment_id: sid, section_id: sectionId, body: body });
      });
    });
    Object.keys(obj(backup.reflections)).forEach(function (sid) {
      if (!enrollmentIds[sid]) return;
      Object.keys(obj((backup.reflections as NonNullable<BackupFile['reflections']>)[sid])).forEach(
        function (sectionId) {
          const r = obj((backup.reflections as NonNullable<BackupFile['reflections']>)[sid][sectionId]);
          const confidence = num(r.confidence, 0);
          if (!sectionIds[sectionId] || (!r.text && !confidence)) return;
          p.reflections.push({
            enrollment_id: sid,
            section_id: sectionId,
            body: textOf(r.text),
            confidence: confidence >= 1 && confidence <= 5 ? Math.floor(confidence) : null,
          });
        },
      );
    });
    Object.keys(obj(backup.overrides)).forEach(function (sid) {
      if (!enrollmentIds[sid]) return;
      Object.keys(obj((backup.overrides as NonNullable<BackupFile['overrides']>)[sid])).forEach(function (sectionId) {
        const o = obj((backup.overrides as NonNullable<BackupFile['overrides']>)[sid][sectionId]);
        const lv = level14(o.level);
        if (sectionIds[sectionId] && lv)
          p.section_overrides.push({
            enrollment_id: sid,
            section_id: sectionId,
            level: lv,
            reason: orNull(o.reason),
          });
      });
    });
    const labels: Record<string, boolean> = {};
    arr(backup.customTags).forEach(function (label) {
      label = textOf(label).trim();
      if (label && !labels[label]) {
        labels[label] = true;
        p.custom_tags.push({ course_id: cid, label: label });
      }
    });

    // Observations: one per id, with every student it names.
    const observations: Record<string, BackupRow & { enrollment_ids: string[] }> = {};
    const observationOrder: string[] = [];
    Object.keys(obj(backup.observations)).forEach(function (sid) {
      if (!enrollmentIds[sid]) return;
      arr((backup.observations as NonNullable<BackupFile['observations']>)[sid]).forEach(function (ob) {
        if (!ob || !ob.id || !UUID_RE.test(ob.id)) return;
        let row = observations[ob.id];
        if (!row) {
          const ctx = obj(ob.assignmentContext);
          row = observations[ob.id] = {
            id: ob.id,
            course_id: cid,
            body: textOf(ob.text),
            sentiment: SENTIMENTS.indexOf(ob.sentiment) >= 0 ? ob.sentiment : null,
            context_type: orNull(ob.context),
            assessment_id: assessmentsById[ctx.assessmentId as string] ? ctx.assessmentId : null,
            created_at: orNull(ob.created),
            dims: arr(ob.dims).map(textOf),
            level: level14(ob.level),
            template_id: UUID_RE.test(textOf(ob.templateId)) ? ob.templateId : null,
            enrollment_ids: [],
            tag_ids: tagIds[ob.competencyId as string] ? [ob.competencyId] : [],
          };
          observationOrder.push(ob.id);
        }
        if (row.enrollment_ids.indexOf(sid) < 0) row.enrollment_ids.push(sid);
      });
    });
    observationOrder.forEach(function (id) {
      p.observations.push(observations[id]);
    });
    // Follow-ups after every observation, each under one sent above: no
    // students of their own (docs/DECISIONS.md, "Observation follow-ups").
    const followUpsSent: Record<string, boolean> = {};
    Object.keys(obj(backup.observations)).forEach(function (sid) {
      arr((backup.observations as NonNullable<BackupFile['observations']>)[sid]).forEach(function (ob) {
        if (!ob || !observations[ob.id]) return;
        arr(ob.followUps).forEach(function (f) {
          if (!f || !UUID_RE.test(textOf(f.id)) || followUpsSent[f.id]) return;
          const kind = FOLLOW_UP_KINDS.indexOf(f.kind) >= 0 ? f.kind : null;
          if (!kind && !textOf(f.text).trim()) return;
          followUpsSent[f.id] = true;
          p.observations.push({
            id: f.id,
            course_id: cid,
            body: textOf(f.text),
            created_at: orNull(f.created),
            dims: [],
            enrollment_ids: [],
            tag_ids: [],
            follow_up_of: ob.id,
            follow_up_kind: kind,
          });
        });
      });
    });

    // Term ratings: { sid: { 'term-N': {…} } }.
    Object.keys(obj(backup.termRatings)).forEach(function (sid) {
      if (!enrollmentIds[sid]) return;
      Object.keys(obj((backup.termRatings as NonNullable<BackupFile['termRatings']>)[sid])).forEach(function (termId) {
        const m = /^term-(\d+)$/.exec(termId);
        const term = m ? Number(m[1]) : 0;
        if (term < 1 || term > 6) return;
        const t = obj((backup.termRatings as NonNullable<BackupFile['termRatings']>)[sid][termId]);
        const habits: Record<string, number> = {};
        HABIT_KEYS.forEach(function (k) {
          const v = Number(obj(t.habits)[k]);
          if (v >= 1 && v <= 5 && Math.floor(v) === v) habits[k] = v;
        });
        let basis = REPORTING_BASES.indexOf(t.reportingBasis) >= 0 ? t.reportingBasis : 'grade';
        const deadline = /^\d{4}-\d{2}-\d{2}/.test(textOf(t.ieDeadline)) ? textOf(t.ieDeadline).slice(0, 10) : null;
        if (basis === 'ie' && !deadline) basis = 'grade';
        const row = {
          enrollment_id: sid,
          term: term,
          narrative_html: orNull(t.narrative),
          work_habits_rating: level14(t.workHabits),
          participation_rating: level14(t.participation),
          social_traits: arr(t.socialTraits).map(textOf),
          habits: habits,
          approved_at: orNull(t.approvedAt),
          reporting_basis: basis,
          ie_deadline: deadline,
          draft_meta: t.draftMeta && typeof t.draftMeta === 'object' ? t.draftMeta : null,
          strength_tag_ids: arr(t.strengths).filter(function (id) {
            return tagIds[id];
          }),
          growth_tag_ids: arr(t.growthAreas).filter(function (id) {
            return tagIds[id];
          }),
          mention_assessment_ids: arr(t.mentionAssessments).filter(function (id) {
            return assessmentsById[id];
          }),
          mention_observation_ids: arr(t.mentionObs).filter(function (id) {
            return observations[id];
          }),
        };
        const hasContent =
          row.narrative_html ||
          row.work_habits_rating ||
          row.participation_rating ||
          row.social_traits.length ||
          Object.keys(habits).length ||
          row.approved_at ||
          basis !== 'grade' ||
          row.draft_meta ||
          row.strength_tag_ids.length ||
          row.growth_tag_ids.length ||
          row.mention_assessment_ids.length ||
          row.mention_observation_ids.length;
        if (hasContent) p.term_ratings.push(row);
      });
    });

    Object.keys(p).forEach(function (k) {
      if (!p[k].length) delete p[k];
    });
    return p;
  }

  /* The cache fields a backup's sections fill, by backup key. */
  const CACHE_FIELDS: Record<string, string> = {
    students: 'students',
    categories: 'categories',
    assessments: 'assessments',
    scores: 'scores',
    overrides: 'overrides',
    notes: 'notes',
    config: 'courseConfigs',
    learningMap: 'learningMaps',
    modules: 'modules',
    rubrics: 'rubrics',
    rubricChecks: 'rubricChecks',
    statuses: 'statuses',
    flags: 'flags',
    goals: 'goals',
    reflections: 'reflections',
    observations: 'observations',
    termRatings: 'termRatings',
    customTags: 'customTags',
    reportConfig: 'reportConfig',
  };

  /* Everything a restore makes, before anything is written: the new class
     row, its cache fields and the server payload. */
  function planRestore(backup: BackupFile, opts: { makeId?: () => string; name?: string }): BackupPlan {
    opts = opts || {};
    // Each student's own record id, kept for the server to match on.
    const withOriginals = Object.assign({}, backup, {
      students: arr(backup.students).map(function (s) {
        return Object.assign({}, s, { originalPersonId: s && UUID_RE.test(textOf(s.personId)) ? s.personId : null });
      }),
    });
    const remap = remapBackup(withOriginals, opts.makeId!);
    const remapped = remap.backup;
    // remapBackup also rewrote originalPersonId; put the originals back.
    remapped.students.forEach(function (s, i) {
      s.originalPersonId = withOriginals.students[i].originalPersonId;
    });
    const cid = remapped.course;
    const course = restoredCourse(remapped, cid, opts.name);
    const payload = backupToPayload(remapped, course);
    const cache: Record<string, unknown> = {};
    Object.keys(CACHE_FIELDS).forEach(function (key) {
      if (remapped[key as keyof BackupFile] === undefined || remapped[key as keyof BackupFile] === null) return;
      cache[CACHE_FIELDS[key]] =
        key === 'students' ? remapped.students.map(stripOriginal) : remapped[key as keyof BackupFile];
    });
    // The restored class's student page is off on this device as well (see
    // backupToPayload): the backup's switch is not carried into its settings.
    if (cache.courseConfigs && typeof cache.courseConfigs === 'object' && !Array.isArray(cache.courseConfigs)) {
      cache.courseConfigs = Object.assign({}, cache.courseConfigs);
      delete (cache.courseConfigs as Record<string, unknown>).student_page_enabled;
    }
    return { cid: cid, course: course, cache: cache, payload: payload, ids: remap.ids };
  }

  function stripOriginal(s: BackupStudent): BackupStudent {
    const out = Object.assign({}, s);
    delete out.originalPersonId;
    return out;
  }

  /* Photos of student work are never in a class backup, and nor are the
     records of what was sent (Colin, Q22; S8-F2): the backup is built from
     the class's own records, and student work is not one of them. Where a
     class could hold any (its student page is on and it takes work, Send
     Work), the file says so, in its `photos` field. Otherwise undefined,
     which leaves the file as it always was. A restore reads nothing from
     the field. */
  const PHOTOS_NOTE = 'Photos of student work are not in this file.';

  // Restore Class from Backup says the same, once any class takes work.
  const PHOTOS_NOT_IN_BACKUP = 'Photos of student work are not in a backup.';

  /* Bulletins are never in a class backup either, as handouts are not
     (docs/plans/bulletins-plan.md, B1g): they live on the server with their
     files and what students did on them, and go with the class. Every file
     says so in its `bulletins` field, and Restore Class from Backup says it
     too. A restore reads nothing from the field. */
  const BULLETINS_NOTE = 'Bulletins are not in this file.';
  const BULLETINS_NOT_IN_BACKUP = 'Bulletins are not in a backup.';

  /* Quizzes are never in a class backup either (docs/plans/quizzes-plan.md,
     Q6): the questions, the answer key, every student's tries and what the
     teacher confirmed live on the server with the class. Every file says so
     in its `quizzes` field, and Restore Class from Backup says it too. A
     restore reads nothing from the field. */
  const QUIZZES_NOTE = 'Quizzes are not in this file.';
  const QUIZZES_NOT_IN_BACKUP = 'Quizzes are not in a backup.';

  return {
    PHOTOS_NOTE: PHOTOS_NOTE,
    PHOTOS_NOT_IN_BACKUP: PHOTOS_NOT_IN_BACKUP,
    BULLETINS_NOTE: BULLETINS_NOTE,
    BULLETINS_NOT_IN_BACKUP: BULLETINS_NOT_IN_BACKUP,
    QUIZZES_NOTE: QUIZZES_NOTE,
    QUIZZES_NOT_IN_BACKUP: QUIZZES_NOT_IN_BACKUP,
    parseBackup: parseBackup,
    planRestore: planRestore,
  };
})();

window.FVBackupRestore = FVBackupRestore; // bridge until the classic files that read it import it
