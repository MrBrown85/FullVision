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
    #expect(server.count("post_bulletin") == 0)

    server.online.withLock { $0 = true }
    _ = try await again.call("FullVisionTeacher.setOnline(true)")
    for _ in 0..<200 where server.count("finish_bulletin_file") == 0 {
      try await Task.sleep(for: .milliseconds(100))
    }
    // Opened once more: nothing goes a second time.
    let last = try await opened(store, server, online: true)
    try await Task.sleep(for: .seconds(2))
    _ = last
    #expect(server.count("post_bulletin") == 1)
    #expect(server.count("finish_bulletin_file") == 1)
    #expect(server.uploads.withLock { $0 } == [photo.jpeg])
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
    #expect(server.count("edit_bulletin") == 0)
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
    _ = try await engine.call("FullVisionTeacher.open('\(BulletinServer.course)')")
    _ = try await engine.call("refreshBulletins('\(BulletinServer.course)', { force: true })")
    return engine
  }

  private static func board() -> Data {
    UIGraphicsImageRenderer(size: CGSize(width: 400, height: 300)).jpegData(withCompressionQuality: 0.8) { context in
      UIColor.systemGreen.setFill()
      context.fill(CGRect(x: 40, y: 40, width: 200, height: 100))
    }
  }
}

/// A signed-in teacher's server with one class, keeping the calls made and the photos sent up.
private final class BulletinServer: EngineHost {
  static let course = "11111111-1111-4111-8111-111111111111"
  static let classId = Door.ClassId(rawValue: course)
  private static let bulletin = "22222222-2222-4222-8222-222222222222"
  private static let file = "33333333-3333-4333-8333-333333333333"

  let online = OSAllocatedUnfairLock(initialState: true)
  let uploads = OSAllocatedUnfairLock(initialState: [Data]())
  private let calls = OSAllocatedUnfairLock(initialState: [String]())

  func count(_ name: String) -> Int { calls.withLock { all in all.count { $0.hasSuffix("/rpc/" + name) } } }

  func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    guard online.withLock({ $0 }) else { return (0, "") }
    let request = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
    let path = request?["path"] as? String ?? ""
    calls.withLock { $0.append(path) }
    if let file { uploads.withLock { $0.append(file) } }
    let key = (request?["body"] as? [String: Any])?["p_idempotency_key"] as? String ?? ""
    return (200, answer(path.split(separator: "/").last.map(String.init) ?? "", key: key))
  }

  func sessionJSON() -> String? {
    #"{"access_token":"token","user":{"id":"aaaaaaaa-0000-4000-8000-00000000000a","email":"t@example.ca"}}"#
  }
  func refresh() async -> String? { sessionJSON() }
  func signOut() {}

  private func answer(_ name: String, key: String) -> String {
    let course = #"{"id":"\#(Self.course)","name":"History 12","grade_level":"12","grading_system":"letter"}"#
    let posted = { (visible: Bool) in
      let when = visible ? #""2026-12-19T12:00:00Z""# : "null"
      return #"{"id":"\#(Self.bulletin)","kind":"announcement","body":"Lab goggles tomorrow","visible":\#(visible),"#
        + #""posted_at":\#(when),"idempotency_key":"\#(key)","files":[{"id":"\#(Self.file)","kind":"photo","#
        + #""position":1,"page_count":1,"paths":["\#(Self.course)/\#(Self.file)/1.jpg"]}]}"#
    }
    switch name {
    case "list_teacher_courses": return "[\(course)]"
    case "get_class_bundle":
      return #"{"bundle_schema":2,"version":1,"gradebook":{"course":\#(course),"students":[],"assessments":[]}}"#
    case "list_bulletins": return #"{"bulletins":[]}"#
    case "post_bulletin": return #"{"bulletin":\#(posted(false))}"#
    case "finish_bulletin_file": return #"{"status":"ready","bulletin":\#(posted(true))}"#
    default: return "{}"
    }
  }
}
