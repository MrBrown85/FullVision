import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// One Mac: what is kept on it, who is signed in, and the server it reaches. `desk()` is the app opened on it.
@MainActor
struct OneMac {
  static let pack = URL(filePath: #filePath).appending(path: "../../../../build/door-pack").standardizedFileURL

  let store = Store(
    url: .temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"), locksWithScreen: false)!
  let demo = Store(
    url: .temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"), locksWithScreen: false)!
  let keeper = KeptInMemory()
  let defaults = UserDefaults(suiteName: "one-mac-\(UUID().uuidString)")!
  let server: StandInServer
  let internet = Internet()

  init() throws {
    // With the screen off, the animations of a window opening and closing never finish, and each holds a thread. At 76
    // held, nothing else got one and the tests stopped for good (Dec 23 2026).
    UserDefaults.standard.register(defaults: ["NSAutomaticWindowAnimationsEnabled": false])
    server = try StandInServer(folder: Self.pack)
  }

  func desk(resources: Bundle? = nil) throws -> Desk {
    let resources = try resources ?? #require(Bundle(path: Self.pack.path))
    let account = Account(keeper: keeper, defaults: defaults, server: server.connection, line: server.line)
    return Desk(account: account, store: store, demo: demo, resources: resources, connection: internet.heard())
  }

  func signedIn() async throws -> Desk {
    let desk = try desk()
    await desk.open()
    desk.steps.email = "t@example.ca"
    await desk.steps.signIn(StandInServer.password)
    #expect(desk.phase == .open)
    return desk
  }

  /// Everything kept on this Mac for the teacher, by name.
  var kept: [String] { (0..<store.count).compactMap { store.key(at: $0) } }

  func goOffline(_ gone: Bool = true) {
    server.goOffline(gone)
    internet.isThere = !gone
  }
}

@MainActor
final class Internet {
  private var feeds: [AsyncStream<Bool>.Continuation] = []
  var isThere = true { didSet { feeds.forEach { $0.yield(isThere) } } }

  func heard() -> AsyncStream<Bool> {
    let (stream, feed) = AsyncStream.makeStream(of: Bool.self)
    feed.yield(isThere)
    feeds.append(feed)
    return stream
  }
}

/// Waits for what is on its way, up to twenty seconds: a whole window takes several when every suite runs at once.
@MainActor
/// `tries`, 20 ms apart: more than 20 seconds for what waits on a Mac busy with other runs.
func until(
  tries: Int = 1000, sourceLocation: SourceLocation = #_sourceLocation, _ isSo: () async throws -> Bool
) async throws {
  for _ in 0..<tries {
    // Asked no more once it is so: some of these press a key, or read the whole window.
    if try await isSo() { return }
    try await Task.sleep(for: .milliseconds(20))
  }
  #expect(try await isSo(), sourceLocation: sourceLocation)
}
