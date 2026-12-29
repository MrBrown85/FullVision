import Foundation
import SQLite3
import TeacherKitTesting
import Testing

@testable import TeacherKit

/// What a teacher did is kept, or the data layer is told it was not.
@Suite(.inTime)
struct StoreTests {
  private let url: URL
  init() throws { url = try Scratch.made().appending(path: "store.sqlite") }

  @Test func aFileThatIsNotAStoreIsPutAsideAndANewOneKeeps() throws {
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data(repeating: 65, count: 9000).write(to: url)
    try #require(Store(url: url, locksWithScreen: false)).set("mark", "4")
    let again = try #require(Store(url: url, locksWithScreen: false))
    #expect(again.get("mark") == "4")
    let aside = url.deletingLastPathComponent().appending(path: "damaged.sqlite")
    #expect(try Data(contentsOf: aside).count == 9000)
    again.clear()
    #expect(!FileManager.default.fileExists(atPath: aside.path))
  }

  @Test func whatCanBeReadOfADamagedStoreIsKept() throws {
    var store = Store(url: url, locksWithScreen: false)
    for index in 0..<200 { store?.set("key\(index)", String(repeating: "x", count: 2000)) }
    store = nil  // closing it puts everything in the one file
    let file = try FileHandle(forWritingTo: url)
    let size = try file.seekToEnd()
    try file.seek(toOffset: size / 2 / 4096 * 4096)
    try file.write(contentsOf: Data(repeating: 255, count: 4096 * 4))
    try file.close()
    let mended = try #require(Store(url: url, locksWithScreen: false))
    #expect(mended.get("key0") != nil)
    let kept = mended.count
    mended.set("new", "1")
    let again = try #require(Store(url: url, locksWithScreen: false))
    #expect(again.count == kept + 1)
    #expect(again.get("new") == "1")
  }

  /// The new layer's marks and waiting changes (layer/app/): several writes are one, and a damaged file gives up none that
  /// can be read.
  @Test func rowsAreWrittenTogetherOrNotAtAll() throws {
    var store = Store(url: url, locksWithScreen: false)
    let first = #"[{"space":"waiting","key":"b","value":"{\"level\":3}"},{"space":"waiting","key":"a","value":"2"}]"#
    #expect(store?.write(rows: first) == "")
    // The second of these can't be done, so the first isn't either.
    #expect(store?.write(rows: #"[{"space":"waiting"},{"key":"a"}]"#) != "")
    #expect(
      store?.write(rows: #"[{"space":"waiting","key":"a","value":"4"},{"space":"marks 1","key":"\"","value":"1"}]"#)
        == "")
    store = nil
    let again = try #require(Store(url: url, locksWithScreen: false))
    #expect(again.rows(in: "waiting") == #"[["b",{"level":3}],["a",4]]"#)
    #expect(again.rows(in: "marks 1") == #"[["\"",1]]"#)
    #expect(again.write(rows: #"[{"start":"marks "},{"space":"waiting","key":"b"}]"#) == "")
    #expect(again.rows(in: "marks 1") == "[]" && again.rows(in: "waiting") == #"[["a",4]]"#)
  }

  /// Held by another, the file takes nothing. The data layer hears no, as it does of a full disk, and nothing looks kept.
  @Test func aWriteThatFailsIsNotKept() throws {
    let store = try #require(Store(url: url, locksWithScreen: false))
    #expect(store.set("mark", "3"))
    var other: OpaquePointer?
    sqlite3_open_v2(url.path, &other, SQLITE_OPEN_READWRITE, nil)
    defer { sqlite3_close(other) }
    sqlite3_exec(other, "BEGIN IMMEDIATE", nil, nil, nil)
    #expect(!store.set("mark", "4") && !store.set("new", "1"))
    #expect(store.get("mark") == "3" && store.get("new") == nil && store.count == 1)
    sqlite3_exec(other, "ROLLBACK", nil, nil, nil)
    #expect(store.set("mark", "4") && store.get("mark") == "4")
  }

  /// One that can't be begun, as on a full disk, is no store: work kept in it would not be there the next time.
  @Test func aStoreThatCannotBeBegunDoesNotOpen() throws {
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data().write(to: url)
    try FileManager.default.setAttributes([.posixPermissions: 0o444], ofItemAtPath: url.path)
    #expect(Store(url: url, locksWithScreen: false) == nil)
    try FileManager.default.setAttributes([.posixPermissions: 0o644], ofItemAtPath: url.path)
    #expect(Store(url: url, locksWithScreen: false)?.set("mark", "3") == true)
  }

  /// Read as anyone with the Mac account's files could: SQLite leaves deleted rows in its files.
  @Test func noNameCanBeReadInTheFilesAfterSigningOut() throws {
    let name = "Zebediah Quill"
    func isInTheFiles() throws -> Bool {
      let files = try FileManager.default.contentsOfDirectory(
        at: url.deletingLastPathComponent(), includingPropertiesForKeys: nil)
      return try files.contains { try Data(contentsOf: $0).range(of: Data(name.utf8)) != nil }
    }
    var store = Store(url: url, locksWithScreen: false)
    for round in 0..<3 {
      for index in 0..<100 { store?.set("class\(index)", String(repeating: "\(name) \(round) ", count: 200)) }
    }
    for index in 0..<50 { store?.remove("class\(index)") }
    let photo = try #require(store?.put(Data(String(repeating: name, count: 1000).utf8), type: "image/jpeg"))
    #expect(store?.keep(#"[{"meta":{"id":"1","student":"\#(name)"},"photo":"\#(photo)"}]"#) == "")
    #expect(store?.keep(copy: "report", String(repeating: name, count: 1000)) == true)
    #expect(try isInTheFiles())

    store?.wipe()
    #expect(try !isInTheFiles(), "still open")
    store?.set("mark", "4")
    store = nil
    #expect(try !isInTheFiles(), "closed")
    #expect(Store(url: url, locksWithScreen: false)?.get("mark") == "4")
  }

  /// One made before Dec 23 2026 can't be opened behind a locked screen
  /// (docs/decisions/2026-12-23-mac-store-while-locked.md). Nor can one be made then, so there is nothing to test.
  @Test(.enabled("This Mac makes no such file, as behind a locked screen or on GitHub's") { try Self.makesOldStores() })
  func aStoreAlreadyOnAMacGetsTheUsualProtection() throws {
    func protection() throws -> [FileProtectionType?] {
      try ["", "-wal", "-shm"].map {
        try FileManager.default.attributesOfItem(atPath: url.path + $0)[.protectionKey] as? FileProtectionType
      }
    }
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    var old: OpaquePointer?
    #expect(sqlite3_open_v2(url.path, &old, Self.asBefore, nil) == SQLITE_OK)
    let table = "CREATE TABLE kept (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
    sqlite3_exec(old, "PRAGMA journal_mode = WAL; \(table); INSERT INTO kept VALUES ('mark', '4')", nil, nil, nil)
    sqlite3_close(old)
    #expect(try protection().prefix(2) == [.complete, .complete])

    let store = try #require(Store(url: url))
    #expect(store.get("mark") == "4")
    #expect(try protection() == Array(repeating: .completeUntilFirstUserAuthentication, count: 3))
  }

  private static let asBefore = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FILEPROTECTION_COMPLETE

  private static func makesOldStores() throws -> Bool {
    let url = try Scratch.made().appending(path: "old.sqlite")
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    var store: OpaquePointer?
    defer { sqlite3_close(store) }
    guard sqlite3_open_v2(url.path, &store, asBefore, nil) == SQLITE_OK else { return false }
    // GitHub's Macs make the file without the protection.
    let made = try FileManager.default.attributesOfItem(atPath: url.path)
    return made[.protectionKey] as? FileProtectionType == .complete
  }

  @Test func aFullDiskIsToldToTheDataLayer() async throws {
    let store = try #require(Store(url: url, locksWithScreen: false))
    store.set("mark", "3")
    store.run("PRAGMA max_page_count = 1")
    #expect(!store.set("mark", String(repeating: "4", count: 100_000)))
    #expect(store.get("mark") == "3")

    let engine = Engine(
      store: store, host: nil, resources: try #require(Bundle(path: Pack.folder.path)), pack: "door-pack")
    try? await engine.start()
    let name = try await engine.call(
      "(() => { try { localStorage.setItem('mark', 'x'.repeat(100000)); } catch (e) { return e.name; } })()")
    #expect(name == "\"QuotaExceededError\"")
  }

  /// JavaScript keeps its own copy of what it has read. Whoever changes the store, the two say the same.
  @Test func javaScriptAndTheStoreAgreeWhoeverChangesIt() async throws {
    let store = try #require(Store(url: url, locksWithScreen: false))
    let engine = Engine(
      store: store, host: nil, resources: try #require(Bundle(path: Pack.folder.path)), pack: "door-pack")
    try? await engine.start()
    store.clear()
    func run(_ script: String) async throws { _ = try await engine.call("(() => { \(script) })()") }
    func agree(_ mark: String?, _ count: Int, _ after: Comment) async throws {
      let read = try await engine.value(String?.self, "localStorage.getItem('mark')") ?? nil
      let keys = try await engine.value(
        [String].self, "Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))")
      #expect(read == mark && store.get("mark") == mark, after)
      #expect(keys == (0..<store.count).compactMap { store.key(at: $0) } && store.count == count, after)
    }
    try await agree(nil, 0, "nothing kept")
    try await run("localStorage.setItem('mark', 3); localStorage.setItem('note', 'x')")
    try await agree("3", 2, "written")
    store.set("mark", "2")
    try await agree("2", 2, "written by Swift, or by another engine")
    try await run("localStorage.removeItem('mark')")
    try await agree(nil, 1, "removed")
    try await run("localStorage.setItem('mark', '4')")
    store.remove("mark")
    try await agree(nil, 1, "removed by Swift")
    try await run("localStorage.setItem('mark', '4'); localStorage.clear()")
    try await agree(nil, 0, "cleared")
    try await run("localStorage.setItem('mark', '4')")
    store.wipe()
    try await agree(nil, 0, "wiped by Swift, as signing out does")
    try await run("localStorage.setItem('mark', '3')")
    store.run("PRAGMA max_page_count = 1")
    try await run("try { localStorage.setItem('mark', 'x'.repeat(100000)); } catch {}")
    try await agree("3", 1, "the disk was full")
    try await run("localStorage.getItem('mark'); try { localStorage.setItem('mark', 'x'.repeat(100000)); } catch {}")
    try await agree("3", 1, "the disk was full, and the mark had been read")
  }
}
