import Foundation
import Testing

@testable import TeacherKit

/// What a teacher did is kept, or the data layer is told it was not.
struct StoreTests {
  private let url = URL.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite")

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
