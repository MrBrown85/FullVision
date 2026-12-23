import Foundation
import Network
import Observation
import TeacherKit
import TeacherReports

/// The open app: its engine, the classes, the class on screen, the sync dot and To Grade. Everything it shows is read
/// from the web's data layer in the engine; nothing here works out a grade or a count of its own.
@MainActor @Observable
final class Teacher {
  enum Phase: Equatable {
    case signIn
    case opening
    case open
    /// Signed in to an account set to be deleted on that day: Restore, or Continue Deletion.
    case restore(String)
    case failed(String)
  }

  struct Course: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String
  }

  struct Dot: Codable, Equatable, Sendable {
    var status = "idle"
    var title = "All changes saved"
  }

  let account: Account
  private(set) var phase: Phase = .opening
  private(set) var classes: [Course] = []
  private(set) var classID: String?
  private(set) var dot = Dot()
  private(set) var toGrade = 0
  private(set) var bulletinsOn = false
  /// Goes up whenever what the data layer holds has changed. A screen reads in `.task(id: teacher.version)`.
  private(set) var version = 0
  /// Local ids the server has given its own ids for. A screen that keeps an id asks `current` before using it.
  private var rekeyed: [String: String] = [:]
  @ObservationIgnored private(set) var engine: Engine!
  @ObservationIgnored private let store: Store
  @ObservationIgnored private let resources: Bundle
  @ObservationIgnored private var watching: Task<Void, Never>?
  @ObservationIgnored private let connection = NWPathMonitor()
  /// Whether the phone is online, once it has said. An engine started after that is told as it opens.
  @ObservationIgnored private var online: Bool?

  var isDemo: Bool { account.state == .demo }
  var className: String { classes.first { $0.id == classID }?.name ?? "" }

  init(account: Account, store: Store, resources: Bundle = .main) {
    self.account = account
    self.store = store
    self.resources = resources
    engine = makeEngine()
    phase = account.state == .signedOut ? .signIn : .opening
    connection.pathUpdateHandler = { [weak self] path in
      let online = path.status == .satisfied
      Task { @MainActor in
        self?.online = online
        _ = try? await self?.engine.call("FullVisionTeacher.setOnline(\(online))")
      }
    }
    connection.start(queue: .main)
  }

  private func makeEngine() -> Engine {
    Engine(
      store: store, host: account, resources: resources,
      changed: { [weak self] from, to in Task { @MainActor in self?.changed(from, to) } },
      failed: CrashReports.engineError)
  }

  /// Something changed: the screens read again. Called by the data layer, and by a screen after a write of its own.
  func changed(_ from: String = "", _ to: String = "") {
    if !from.isEmpty { rekeyed[from] = to }
    version += 1
  }

  /// An id as it is now: the server's, once a new item has one.
  func current(_ id: String) -> String { rekeyed[id] ?? id }

  /// The app is on screen again: the class is checked for news.
  func shown() async {
    guard phase == .open else { return }
    _ = try? await engine.call("FullVisionTeacher.shown()")
    await read()
  }

  /// Opens the app once, when it first shows.
  func openOnce() async {
    guard phase == .opening, classID == nil else { return }
    await open()
  }

  /// Opens the data layer on the class last open, as the phone page does when it loads.
  func open() async {
    phase = .opening
    do {
      try await engine.start()
      // Without setOnline's event: nothing waiting is sent before the classes are open.
      if let online { _ = try await engine.call("navigator.onLine = \(online)") }
      classID = try await engine.value(String.self, "FullVisionTeacher.open()")
      await read()
      phase = .open
      watch()
    } catch {
      phase = .failed("FullVision couldn't open. Close the app and open it again.")
    }
  }

  func signedIn(_ session: TeacherSession) async {
    account.signedIn(session)
    phase = .opening
    if let day = await deletionDay() {
      phase = .restore(day)
      return
    }
    await open()
  }

  func startDemo() async {
    account.startDemo()
    do {
      try await engine.start()
      _ = try await engine.call("FullVisionTeacher.startDemo()")
    } catch {
      phase = .failed("Demo Mode couldn't start. Close the app and open it again.")
      return
    }
    await open()
  }

  func switchClass(_ id: String) async {
    guard id != classID else { return }
    let quoted = Self.quote(id)
    _ = try? await engine.call("(setActiveCourse(\(quoted)), initData(\(quoted)))")
    classID = id
    changed()
    await read()
  }

  /// Pull to refresh: the class read again from the server, as the phone page's pull does.
  func refresh() async {
    guard let classID else { return }
    _ = try? await engine.call("initData(\(Self.quote(classID)), { force: true })")
    await read()
  }

  /// A tap on the sync dot: a red one tries again at once (shared/data.ts, retryFromSyncDot).
  func tapDot() async {
    _ = try? await engine.call("retryFromSyncDot()")
    await read()
  }

  /// What the screens show, read again.
  func read() async {
    classes = (try? await engine.value([Course].self, Self.classList)) ?? []
    dot = (try? await engine.value(Dot.self, "getSyncDotState()")) ?? Dot()
    bulletinsOn = (try? await engine.value(Bool.self, "BuildFlags.on('bulletins')")) ?? false
    // Opened the first time with no internet, the app had no classes to open one of.
    if classID == nil, !classes.isEmpty { classID = try? await engine.value(String.self, "getActiveCourse()") }
    if let classID {
      toGrade = (try? await engine.value(Int.self, "GraderWork.classWorkCounts(\(Self.quote(classID))).tograde")) ?? 0
    }
  }

  /// The sync dot and To Grade kept current while the app is on screen.
  private func watch() {
    watching?.cancel()
    watching = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(2))
        await self?.read()
      }
    }
  }

  /// A fresh engine, as a web page loads fresh after sign-out: nothing of the last teacher stays in memory.
  func reset() {
    watching?.cancel()
    engine = makeEngine()
    rekeyed = [:]
    version += 1
    classes = []
    classID = nil
    toGrade = 0
    dot = Dot()
    phase = account.state == .signedOut ? .signIn : .opening
  }

  static let classList = """
    Object.values(COURSES || {}).filter(c => c && !c.archived && !c.deletedAt)
      .map(c => ({ id: String(c.id), name: String(c.name || 'Untitled class') }))
    """

  nonisolated static func quote(_ text: String) -> String {
    let data = (try? JSONSerialization.data(withJSONObject: [text])) ?? Data()
    return (String(bytes: data, encoding: .utf8)?.dropFirst().dropLast()).map(String.init) ?? #""""#
  }
}
