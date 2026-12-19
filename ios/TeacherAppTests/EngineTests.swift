import Foundation
import Testing

@testable import TeacherApp

/// The web's data layer in Apple's JavaScript engine (Engine): Demo Mode opens, a mark is kept through a restart, and
/// the grades are the golden grades (tests/fixtures/golden-grades.json), as tests/teacher-pack.test.js proves in Node.
@MainActor
struct EngineTests {
  static let repo = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent()

  func freshStore() -> Store {
    Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
  }

  @Test func demoMarkIsKeptThroughARestart() async throws {
    let store = freshStore()
    let first = Engine(store: store, host: nil)
    try await first.start()
    _ = try await first.call("FullVisionTeacher.startDemo()")
    let cell = """
      (() => { const a = getAssessments('sci8').find(x => !x.rubricId && !isPointsScored(x));
        return { sid: getStudents('sci8')[0].id, aid: a.id, tid: a.tagIds[0] }; })()
      """
    let picked = try #require(try await first.value([String: String].self, cell))
    let (sid, aid, tid) = (picked["sid"]!, picked["aid"]!, picked["tid"]!)
    _ = try await first.call("upsertScore('sci8', '\(sid)', '\(aid)', '\(tid)', 4, '2026-12-19', 'summative', '')")

    let again = Engine(store: store, host: nil)
    try await again.start()
    #expect(try await again.value(String.self, "FullVisionTeacher.open()") == "sci8")
    let score = """
      (getScores('sci8')['\(sid)'] || []).find(e => e.assessmentId === '\(aid)' && e.tagId === '\(tid)').score
      """
    #expect(try await again.value(Int.self, score) == 4)
  }

  @Test func givesTheGoldenGrades() async throws {
    let golden =
      try JSONSerialization.jsonObject(
        with: Data(contentsOf: Self.repo.appending(path: "tests/fixtures/golden-grades.json"))) as? [String: Any]
    let classes = try #require(golden?["classes"] as? [String: Any])
    let demo = try #require(classes["demo-science-8"] as? [String: Any])
    let year = try #require(((demo["views"] as? [String: Any])?["year"] as? [String: Any])?["levels"] as? [String: Any])

    // The clock fixed where the golden file fixed it (tests/helpers/student-math.js, pinClock).
    let pin = """
      Date = (function (Real, fixed) {
        function D(...a) { return new.target ? new Real(...(a.length ? a : [fixed])) : new Real(fixed).toString(); }
        D.prototype = Real.prototype; D.now = () => fixed; D.parse = Real.parse; D.UTC = Real.UTC; return D;
      })(Date, Date.parse('2026-11-09T12:00:00.000Z'));
      """
    let engine = Engine(store: freshStore(), host: nil, prelude: pin)
    try await engine.start()
    // Seeded as tests/helpers/golden-grades.js seeds it: without the sample quizzes and recordings, year to date.
    let levels = """
      (() => {
        startDemoMode(); CURRICULUM_INDEX = _CURRICULUM_DATA; seedIfNeeded();
        saveAssessments('sci8', getAssessments('sci8')
          .filter(a => !/^sci8-quiz-/.test(a.id) && !['sci8a22', 'sci8a23'].includes(a.id)));
        setActiveTerm('sci8', null); clearProfCache();
        const out = {};
        getStudents('sci8').forEach(s => {
          const tags = {};
          getAllTags('sci8').forEach(t => (tags[t.id] = getTagProficiency('sci8', s.id, t.id)));
          out[s.id] = { overall: getOverallProficiency('sci8', s.id), competencies: tags };
        });
        return out;
      })()
      """
    let now = try #require(try await engine.value([String: Levels].self, levels))
    #expect(now.count == year.count)
    for (sid, want) in year {
      let want = try #require(want as? [String: Any])
      #expect(now[sid]?.overall == want["overall"] as? Double, "\(sid) overall")
      for (tag, level) in (want["competencies"] as? [String: Any]) ?? [:] {
        #expect(now[sid]?.competencies[tag] == level as? Double, "\(sid) \(tag)")
      }
    }
  }

  struct Levels: Decodable {
    let overall: Double?
    let competencies: [String: Double?]
  }
}
