// What the iPhone app calls in the pack, beside the data layer's own functions (getStudents, studentGradeSummary and
// the rest, which hang on the global object as on the web page). Loaded last, after every file it calls.
const g = globalThis;

g.FullVisionTeacher = {
  /** One class from the server, as the web page loads it: `course` is its list_teacher_courses row and `bundle` what
      get_class_bundle answers for it. Both arrive as JSON text. Gives the class id. */
  loadClass(courseJson, bundleJson) {
    const course = JSON.parse(courseJson);
    const bundle = JSON.parse(bundleJson);
    g.COURSES = Object.assign({}, g.COURSES || {}, g._canonicalCoursesToBlob([course]));
    g._cache.courses = g.COURSES;
    g._bundleToCache(course.id, bundle);
    if (typeof g.clearProfCache === 'function') g.clearProfCache();
    return course.id;
  },

  /** Demo Mode's class, made by the web page's own seed (shared/seed-data.js), the only sample data (CLAUDE.md rule
      4). `bankJson` is the curriculum bank's index for its courses, as the web page has it in Demo Mode. */
  startDemo(bankJson) {
    g.isDemoMode = () => true;
    g.CURRICULUM_INDEX = JSON.parse(bankJson);
    g.seedIfNeeded();
    return Object.keys(g.COURSES || {});
  },
};
