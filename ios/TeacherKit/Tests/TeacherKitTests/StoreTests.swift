import Foundation
import Testing

@testable import TeacherKit

/// What a teacher did is kept, or the data layer is told it was not.
struct StoreTests {
  private let url = URL.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite")

  @Test func aFileThatIsNotAStoreIsPutAsideAndANewOneKeeps() throws {
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data(repeating: 65, count: 9000).write(to: url)
    try #require(Store(url: url)).set("mark", "4")
    let again = try #require(Store(url: url))
    #expect(again.get("mark") == "4")
    let aside = url.deletingLastPathComponent().appending(path: "damaged.sqlite")
    #expect(try Data(contentsOf: aside).count == 9000)
    again.clear()
    #expect(!FileManager.default.fileExists(atPath: aside.path))
  }

  @Test func whatCanBeReadOfADamagedStoreIsKept() throws {
    var store = Store(url: url)
    for index in 0..<200 { store?.set("key\(index)", String(repeating: "x", count: 2000)) }
    store = nil  // closing it puts everything in the one file
    let file = try FileHandle(forWritingTo: url)
    let size = try file.seekToEnd()
    try file.seek(toOffset: size / 2 / 4096 * 4096)
    try file.write(contentsOf: Data(repeating: 255, count: 4096 * 4))
    try file.close()
    let mended = try #require(Store(url: url))
    #expect(mended.get("key0") != nil)
    let kept = mended.count
    mended.set("new", "1")
    let again = try #require(Store(url: url))
    #expect(again.count == kept + 1)
    #expect(again.get("new") == "1")
  }

  @Test func aFullDiskIsToldToTheDataLayer() async throws {
    let store = try #require(Store(url: url))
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
}
