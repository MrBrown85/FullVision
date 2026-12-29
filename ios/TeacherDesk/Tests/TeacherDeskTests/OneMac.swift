import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// One Mac: what is kept on it, who is signed in, and the server it reaches. `desk()` is the app opened on it.
@MainActor
struct OneMac {
  static let pack = URL(filePath: #filePath).appending(path: "../../../../build/door-pack").standardizedFileURL

  let store = Scratch.store { Store(url: $0, locksWithScreen: false) }
  let demo = Scratch.store { Store(url: $0, locksWithScreen: false) }
  let keeper = KeptInMemory()
  let defaults = UserDefaults(suiteName: "one-mac-\(UUID().uuidString)")!
  let server: StandInServer
  let internet = Internet()

  init() throws {
    _ = Stops.said
    _ = MainLoop.kept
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

  /// The app opened again as after a restart: what is kept is read from the file, by nothing that wrote it.
  func restarted() throws -> Desk {
    let resources = try #require(Bundle(path: Self.pack.path))
    let account = Account(keeper: keeper, defaults: defaults, server: server.connection, line: server.line)
    let read = try #require(Store(url: store.url, locksWithScreen: false))
    return Desk(account: account, store: read, demo: demo, resources: resources, connection: internet.heard())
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

/// The looks of one wait. Every page a test opens is drawn on the one main thread, and reading a whole page as VoiceOver
/// does holds it. Looked at every 20 ms, four waiting tests left the pages no time to arrive, and the Mac's tests ran out
/// of their 30 minutes (Dec 24 2026). So a wait rests for twice as long as its last look took.
@MainActor
struct Looks {
  /// GitHub's Macs take four to five times as long as Colin's (Dec 26 2026; ios/test-mac.sh).
  private static let patience = getenv("FV_SLOW_MAC") == nil ? 1 : 4
  private let clock = ContinuousClock()
  private let ends: ContinuousClock.Instant
  private let most: Int
  private var count = 0

  /// `most` looks at 20 ms apart. Longer looks end after three times that long, with no fewer than 100 of them.
  init(_ most: Int = 1000) {
    self.most = most * Self.patience
    ends = clock.now + .milliseconds(60 * most * Self.patience)
  }

  /// Whether it is so, looking again until it is or the wait is over.
  mutating func see(_ isSo: () async throws -> Bool) async throws -> Bool {
    while true {
      let began = clock.now
      // Asked no more once it is so: some of these press a key, or read the whole window.
      if try await isSo() { return true }
      count += 1
      if count >= most || (count >= min(100, most) && clock.now > ends) { return false }
      try await Task.sleep(for: max(.milliseconds(20), (clock.now - began) * 2))
    }
  }
}

/// Waits for what is on its way, up to twenty seconds: a whole window takes several when every suite runs at once.
/// `tries` are 20 ms apart: more of them for what waits on a Mac busy with other runs.
@MainActor
func until(
  tries: Int = 1000, sourceLocation: SourceLocation = #_sourceLocation, _ isSo: () async throws -> Bool
) async throws {
  var looks = Looks(tries)
  let isSeen = try await looks.see(isSo)
  #expect(isSeen, "It never came.", sourceLocation: sourceLocation)
}
