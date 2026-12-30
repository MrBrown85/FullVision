import FullVisionKit
import Testing
import UIKit
import os

@testable import TeacherApp
@testable import TeacherKit

/// A bulletin a student could see never posts twice or loses its photo: one written with no connection is kept through
/// closing the app, and posted once when the connection returns.
@MainActor
@Suite(.noInternet)
struct BulletinTests {
  @Test func writtenOfflineSurvivesClosingAndIsPostedOnce() async throws {
    let (store, server) = (EngineTests().freshStore(), BulletinServer())
    let photo = try #require(WorkPage.photo(Self.board()))
    let draft = BulletinDraft()
    draft.words = "Lab goggles tomorrow"
    draft.files = [BulletinDraft.NewFile(kind: "photo", title: "Photo", pages: [photo])]
    do {
      let first = try await opened(store, server, online: true)
      server.online.withLock { $0 = false }
      _ = try await first.call("FullVisionTeacher.setOnline(false)")
      let door = Door(first)
      let files = try await draft.handOver(to: door)
      let answer = try await door.rules.phoneBulletinPosted(BulletinServer.classId, words: draft.asWords, files: files)
      #expect(answer.isDone, "\(answer.why)")
      try await door.letGoOfFiles(files)
    }

    // The app closed with no connection, and opened again: the bulletin is still there, Not Sent Yet.
    let again = try await opened(store, server, online: false)
    let waiting = try await Door(again).rules.readPhoneBulletins(BulletinServer.classId).bulletins
    #expect(waiting.map(\.words) == ["Lab goggles tomorrow"])
    #expect(waiting.first?.problem == "Not Sent Yet")
    // Its photo is there to look at, though no server has it.
    let shown = try #require(waiting.first)
    let address = try await Door(again).bulletinPicture(
      BulletinServer.classId, bulletinId: shown.id, fileId: #require(shown.files.first?.id), page: 0)
    #expect(address.flatMap { Door(again).picture($0) } == photo.jpeg)
    #expect(server.posted.withLock { $0.isEmpty })

    server.online.withLock { $0 = true }
    _ = try await again.call("FullVisionTeacher.setOnline(true)")
    for _ in 0..<200 where server.count("files_arrived") == 0 {
      try await Task.sleep(for: .milliseconds(100))
    }
    // Opened once more: nothing goes a second time.
    let last = try await opened(store, server, online: true)
    try await Task.sleep(for: .seconds(2))
    #expect(server.posted.withLock { $0 } == ["Lab goggles tomorrow"])
    #expect(server.uploads.withLock { $0 }.filter { $0 == photo.jpeg }.count == 1)
    #expect(try await Door(last).rules.readPhoneBulletins(BulletinServer.classId).bulletins.map(\.problem) == [""])
  }

  /// An edit of a bulletin deleted from another device meanwhile is not sent, and says so rather than failing.
  @Test func editingABulletinDeletedMeanwhileSendsNothing() async throws {
    let server = BulletinServer()
    let engine = try await opened(EngineTests().freshStore(), server, online: true)
    let draft = BulletinDraft()
    draft.words = "Changed words"
    let answer = try await Door(engine).rules.phoneBulletinChanged(
      BulletinServer.classId, id: Door.BulletinId(rawValue: "gone"), words: draft.asWords, added: [], removed: [])
    #expect(!answer.isDone && !answer.why.isEmpty)
    #expect(server.changes.withLock { $0 } == 0)
  }

  /// One half written is in the box when the app is opened again, with its photo, and signing out takes it.
  @Test func oneHalfWrittenIsKeptUntilSigningOut() async throws {
    let store = EngineTests().freshStore()
    let photo = try #require(WorkPage.photo(Self.board()))
    let first = Teacher(account: .nobody(), store: store)
    await first.startDemo()
    let writing = Bulletins(teacher: first)
    let draft = writing.box()
    (draft.words, draft.isReminder) = ("Bring your lab", true)
    draft.files = [BulletinDraft.NewFile(kind: "photo", title: "Photo", pages: [photo])]
    await writing.keep(draft)
    writing.keepFiles(draft)

    let again = Teacher(account: first.account, store: store)
    await again.open()
    let box = Bulletins(teacher: again).box()
    #expect(box.words == "Bring your lab" && box.isReminder)
    #expect(box.files.first?.pages.first?.jpeg == photo.jpeg)

    await again.leaveDemo()
    #expect(!store.has("fv-phone-bulletin"))
  }

  private func opened(_ store: Store, _ server: BulletinServer, online: Bool) async throws -> Engine {
    let engine = Engine(store: store, host: server)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.setOnline(\(online))")
    #expect(try await Door(engine).openSignedIn() == BulletinServer.classId)
    return engine
  }

  private static func board() -> Data {
    UIGraphicsImageRenderer(size: CGSize(width: 400, height: 300)).jpegData(withCompressionQuality: 0.8) { context in
      UIColor.systemGreen.setFill()
      context.fill(CGRect(x: 40, y: 40, width: 200, height: 100))
    }
  }
}

/// A signed-in teacher's server with one class, which takes every change (database/functions/exchange.sql) and keeps the
/// photos sent up.
private final class BulletinServer: EngineHost {
  static let course = "11111111-1111-4111-8111-111111111111"
  static let classId = Door.ClassId(rawValue: course)
  private static let teacher = "aaaaaaaa-0000-4000-8000-00000000000a"
  private static var history: [String: Any] {
    [
      "thing": "class", "id": course, "role": "owner", "madeAt": "2026-09-01T16:00:00Z",
      "fields": ["name": "History 12"],
    ]
  }

  let online = OSAllocatedUnfairLock(initialState: true)
  let uploads = OSAllocatedUnfairLock(initialState: [Data]())
  /// The words of each bulletin that came, a second time too.
  let posted = OSAllocatedUnfairLock(initialState: [String]())
  /// How many changes came.
  let changes = OSAllocatedUnfairLock(initialState: 0)
  /// The class and what is in it.
  private let things = OSAllocatedUnfairLock(uncheckedState: [course: history])
  private let calls = OSAllocatedUnfairLock(initialState: [String]())

  func count(_ name: String) -> Int { calls.withLock { all in all.count { $0.hasSuffix("/rpc/" + name) } } }

  func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    guard online.withLock({ $0 }) else { return (0, "") }
    let request = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
    let path = request?["path"] as? String ?? ""
    calls.withLock { $0.append(path) }
    if let file { uploads.withLock { $0.append(file) } }
    let answer = answer(
      path.split(separator: "/").last.map(String.init) ?? "", request?["body"] as? [String: Any] ?? [:])
    let text = (try? JSONSerialization.data(withJSONObject: answer, options: .fragmentsAllowed)) ?? Data()
    return (200, String(bytes: text, encoding: .utf8) ?? "")
  }

  func sessionJSON() -> String? {
    #"{"access_token":"token","user":{"id":"\#(Self.teacher)","email":"t@example.ca"}}"#
  }
  func refresh() async -> String? { sessionJSON() }
  func signOut() {}

  private func answer(_ name: String, _ body: [String: Any]) -> Any {
    switch name {
    case "my_classes": [Self.history]
    case "exchange": exchange(body)
    case "files_arrived": arrived(body["p_files"] as? [String] ?? [])
    default: [String: Any]()
    }
  }

  private func exchange(_ body: [String: Any]) -> [String: Any] {
    let sent = body["p_changes"] as? [[String: Any]] ?? []
    let edits = sent.flatMap { $0["edits"] as? [[String: Any]] ?? [] }
    let words = edits.filter { $0["thing"] as? String == "bulletin" && $0["part"] as? String == "words" }
    let (said, count) = (words.compactMap { $0["put"] as? String }, sent.count)
    posted.withLock { $0 += said }
    let number = changes.withLock {
      $0 += count
      return $0
    }
    // The teacher's own place, which holds no class, is asked the same way.
    let rows = body["p_class"] as? String == Self.course ? kept(edits) : []
    return [
      "number": 1 + number, "whole": true,
      "outcomes": sent.map { ["id": $0["id"] ?? "", "is": "done", "passedOver": [Any]()] },
      "things": rows, "marks": [Any](), "returns": [Any](),
    ]
  }

  private func arrived(_ files: [String]) -> [String] {
    _ = kept(files.map { ["thing": "file", "id": $0, "part": "arrivedAt", "put": "2026-12-19T12:00:00Z"] })
    return files
  }

  /// Everything in the class, once these are made.
  private func kept(_ edits: [[String: Any]]) -> [[String: Any]] {
    things.withLockUnchecked { all in
      for edit in edits {
        guard let id = edit["id"] as? String, let part = edit["part"] as? String else { continue }
        var row = all[id] ?? ["thing": edit["thing"] ?? "", "id": id, "madeAt": "2026-12-19T12:00:00Z"]
        var fields = row["fields"] as? [String: Any] ?? ["postedAt": "2026-12-19T12:00:00Z"]
        fields[part] = edit["put"]
        row["fields"] = fields
        all[id] = row
      }
      return Array(all.values)
    }
  }
}
