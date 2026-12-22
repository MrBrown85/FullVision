import Foundation

// The door (data-api/, docs/data-api.md) on a Mac: the iPhone app's own engine, unchanged, running the door in Apple's
// JavaScript engine. It opens a class, enters a mark, sees it saved, and finds it after a restart, through the door alone.
// run.sh builds and runs this. The frame of the Mac app (Stage 2) takes it over as its first test.

/// What the engine needs of the app around it.
enum Server {
  static let url = URL(string: "https://example.supabase.co")!
  static let key = "key"
}

enum CrashReports {
  static func engineError(_ problem: String) { print("JavaScript: \(problem)") }
}

struct Student: Decodable { let id, name: String }
struct Assessment: Decodable {
  struct Row: Decodable { let id: String }
  let id, title: String
  let rows: [Row]
}
struct Level: Codable, Equatable { let level, plusMinus: Int }
struct Mark: Decodable { let levels: [String: Level] }
struct Cell: Codable { let classId, studentId, assessmentId: String }
struct Saved: Decodable { let saved: Bool }
struct Saving: Decodable { let state: String }

/// A server that knows one class (run.sh writes it), and keeps the marks it is sent. Offline, nothing answers.
final class OneClass: EngineHost, @unchecked Sendable {
  let answers: [String: Any]
  private let lock = NSLock()
  private var kept: [[String: Any]] = []
  private var offline = false
  init(_ answers: [String: Any]) { self.answers = answers }

  var marks: [[String: Any]] { lock.withLock { kept } }
  var online: Bool { lock.withLock { !offline } }
  func goOffline() { lock.withLock { offline = true } }

  func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    guard let request = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
      let path = request["path"] as? String, !lock.withLock({ offline })
    else { return (0, "") }
    let name = path.split(separator: "/").last.map(String.init) ?? ""
    if name == "upsert_tag_score", let body = request["body"] as? [String: Any] { lock.withLock { kept.append(body) } }
    guard let answer = answers[name], let data = try? JSONSerialization.data(withJSONObject: answer) else {
      return (200, "null")
    }
    return (200, String(decoding: data, as: UTF8.self))
  }

  func sessionJSON() -> String? { #"{"access_token":"token","user":{"id":"\#(Self.teacher)","email":"t@example.ca"}}"# }
  func refresh() async -> String? { sessionJSON() }
  func signOut() {}
  static let teacher = "aaaaaaaa-0000-4000-8000-00000000000a"
}

func json(_ value: some Encodable) throws -> String { String(decoding: try JSONEncoder().encode(value), as: UTF8.self) }

func check(_ what: String, _ passed: Bool) {
  print(passed ? "passed: \(what)" : "FAILED: \(what)")
  if !passed { exit(1) }
}

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let served = try JSONSerialization.jsonObject(with: Data(contentsOf: folder.appending(path: "answers.json")))
let host = OneClass(served as? [String: Any] ?? [:])
let kept = folder.appending(path: "store-\(UUID().uuidString)/store.sqlite")
let (changes, tell) = AsyncStream.makeStream(of: Void.self)

func newEngine() async throws -> Engine {
  guard let store = Store(url: kept), let pack = Bundle(path: folder.path) else { fatalError("No store or no pack") }
  let engine = Engine(store: store, host: host, resources: pack) { _, _ in tell.yield() }
  try await engine.start()
  _ = try await engine.call("FullVisionTeacher.setOnline(\(host.online))")
  return engine
}

let door = try await newEngine()
guard let classId = try await door.value(String.self, "FullVisionDoor.openFullVision()"),
  let student = try await door.value([Student].self, "FullVisionDoor.readStudents('\(classId)', 'lastName')")?.first,
  let piece = try await door.value([Assessment].self, "FullVisionDoor.readAssessments('\(classId)')")?.first,
  let row = piece.rows.first?.id
else { fatalError("The class did not open") }
check("opened a class: \(piece.title), \(student.name)", true)

let cell = try json(Cell(classId: classId, studentId: student.id, assessmentId: piece.id))
let level = Level(level: 2, plusMinus: 1)
let answer = try await door.value(Saved.self, "FullVisionDoor.setLevel(\(cell), '\(row)', \(json(level)))")
check("the door took the mark", answer?.saved == true)

// Nothing here asks again on a timer: the one signal says when to look.
let limit = Task {
  try await Task.sleep(for: .seconds(20))
  check("the door said the mark was saved", false)
}
for await _ in changes {
  let saving = try await door.value(Saving.self, "FullVisionDoor.readSaving()")
  if saving?.state == "saved", !host.marks.isEmpty { break }
}
limit.cancel()
check("the server has it, once", host.marks.count == 1 && host.marks[0]["p_value"] as? Int == 2)

host.goOffline()
let again = try await newEngine()
_ = try await again.call("FullVisionDoor.openFullVision()")
let mark = try await again.value(Mark.self, "FullVisionDoor.readMark(\(cell))")
check("after a restart with no internet, the mark is there", mark?.levels[row] == level)
