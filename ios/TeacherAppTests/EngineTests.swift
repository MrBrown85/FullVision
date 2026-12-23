import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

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

  @Test func screensHearWhatChanged() async throws {
    let heard = Locked<[[String]]>([])
    let engine = Engine(store: freshStore(), host: nil) { heard.set(heard.get() + [[$0, $1]]) }
    try await engine.start()
    _ = try await engine.call("_invalidateAndRerender()")
    _ = try await engine.call(
      "document.dispatchEvent(new CustomEvent('fv:id-rekeyed', { detail: { from: 'c1', to: 'server' } }))")
    #expect(heard.get() == [["", ""], ["c1", "server"]])
  }

  @Test func demoPagesAreKeptThroughARestart() async throws {
    let store = freshStore()
    let first = Engine(store: store, host: nil)
    try await first.start()
    _ = try await first.call("FullVisionTeacher.startDemo()")
    let cell = """
      (() => { for (const a of getAssessments('sci8')) for (const s of getStudents('sci8'))
        if (!getStudentSubmission('sci8', s.id, a.id)) return { sid: s.id, aid: a.id }; })()
      """
    let picked = try #require(try await first.value([String: String].self, cell))
    let (sid, aid) = (picked["sid"]!, picked["aid"]!)
    let (page, small) = (Data(repeating: 7, count: 300_000), Data("small".utf8))
    let add = """
      addStudentWorkPages('sci8', '\(sid)', '\(aid)',
        [{ blob: \(first.file(page)), thumb: \(first.file(small)), width: 1200, height: 1600 }]).then(r => r.result)
      """
    #expect(try await first.value(String.self, add) == "sent")
    #expect(store.loose.isEmpty)

    let again = Engine(store: store, host: nil)
    try await again.start()
    _ = try await again.call("FullVisionTeacher.open()")
    func shown(_ which: String) async throws -> Data? {
      let open = """
        openStudentWorkPage('sci8', getStudentSubmission('sci8', '\(sid)', '\(aid)').files[0], '\(which)')
          .then(p => p.url)
        """
      return again.picture(try #require(try await again.value(String.self, open)))
    }
    #expect(try await shown("page") == page)
    #expect(try await shown("thumb") == small)
    _ = try await again.call("deleteStudentWork('sci8', '\(sid)', '\(aid)')")
    #expect(store.waiting() == "[]")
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
