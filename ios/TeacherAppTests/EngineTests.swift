import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

extension Engine {
  /// Demo Mode begun, as the app begins it (Teacher.open).
  func beginDemo() async throws {
    try await start()
    #expect(try await Door(self).openDemo()?.rawValue == "sci8")
  }

  /// The app opened again on what it kept.
  func openAgain() async throws {
    try await start()
    #expect(try await Door(self).openFullVision()?.rawValue == "sci8")
  }
}

/// The web's data layer in Apple's JavaScript engine (Engine): Demo Mode opens, and a mark is kept through a restart.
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
    try await first.beginDemo()
    let cell = Door.Cell(
      classId: .init(rawValue: "sci8"), studentId: .init(rawValue: "st2"), assessmentId: .init(rawValue: "sci8a1"))
    let had = try #require(try await Door(first).readMark(cell).levels.first)
    let level = Door.Level(level: had.value.level == 1 ? 2 : 1, plusMinus: 0)
    #expect(try await Door(first).setLevel(cell, rowId: had.key, level: level).saved)

    let again = Engine(store: store, host: nil)
    try await again.openAgain()
    #expect(try await Door(again).readMark(cell).levels[had.key] == level)
  }

  @Test func screensHearWhatChanged() async throws {
    let heard = Locked<[[String]]>([])
    let engine = Engine(store: freshStore(), host: nil) { heard.set(heard.get() + [[$0, $1]]) }
    try await engine.beginDemo()
    heard.set([])
    let (science, student) = (Door.ClassId(rawValue: "sci8"), Door.StudentId(rawValue: "st2"))
    try await Door(engine).setFlagged(science, studentId: student, flagged: true)
    _ = try await engine.call("new Promise(done => setTimeout(done, 0))")
    #expect(heard.get().contains(["", ""]))
  }

  @Test func uploadSendsTheFilesBytes() async throws {
    let host = Server200()
    let engine = Engine(store: freshStore(), host: host)
    try await engine.start()
    let page = Data((0..<200_000).map { UInt8($0 % 251) })
    let sent = try await engine.value(
      Bool.self,
      "getSupabase().storage.from('student-photos').upload('a/b.jpg', \(engine.file(page)), {}).then(r => !r.error)")
    #expect(sent == true)
    #expect(host.bodies.get() == [page])
    // What JavaScript itself put together goes as its own bytes, and is let go once sent.
    _ = try await engine.call("getSupabase().storage.from('student-photos').upload('a/c.jpg', new Blob(['é!']), {})")
    #expect(host.bodies.get().last == Data("é!".utf8))
  }

  @Test func aFullPhoneKeepsNoneOfThePages() throws {
    let store = freshStore()
    store.query("PRAGMA max_page_count = 100") { _ in }
    func page(_ id: String, _ bytes: Int) -> String {
      let name = store.put(Data(repeating: 1, count: bytes), type: "image/jpeg")
      return #"{"meta":{"id":"\#(id)"},"photo":"\#(name)","thumb":null}"#
    }
    #expect(store.keep("[\(page("small", 10)),\(page("large", 1_000_000))]") == "full")
    #expect(store.waiting() == "[]")
    #expect(store.loose.count == 2)
    #expect(store.keep("[\(page("small", 10))]") == "")
    #expect(store.waiting() == #"[{"id":"small"}]"#)
  }

  final class Server200: EngineHost {
    let bodies = Locked<[Data]>([])
    func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
      if let file { bodies.set(bodies.get() + [file]) }
      return (200, "{}")
    }
    func sessionJSON() -> String? { nil }
    func refresh() async -> String? { nil }
    func signOut() {}
  }

  @Test func showsTheSampleClassesPages() async throws {
    let engine = Engine(store: freshStore(), host: nil)
    try await engine.start()
    #expect(engine.picture("/assets/sample-work/cell-lab-liam-1.jpg") != nil)
    #expect(engine.picture("/assets/../teacher-pack.js") == nil)
    let size = "fetch('/assets/sample-work/cell-lab-liam-1.jpg').then(r => r.blob()).then(b => b.size)"
    #expect((try await engine.value(Int.self, size) ?? 0) > 1000)
  }

  /// shared/calc.ts, which the pack still holds and layer/grades/ is held to (tests/new-grades-same-as-today.test.js): the
  /// app itself shows layer/grades/' answers (StudentsTests).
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
