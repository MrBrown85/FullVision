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
    /// The phone has no room to open it.
    case full
    case failed(String)
  }

  struct Course: Equatable, Identifiable, Sendable {
    let id: String
    let name: String
  }

  let account: Account
  private(set) var phase: Phase = .opening
  private(set) var classes: [Course] = []
  private(set) var classID: String?
  /// Where the saves are, which the sync dot shows. Nil until it has been read.
  private(set) var saving: Door.Saving?
  private(set) var toGrade = 0
  /// Goes up whenever what the data layer holds has changed. A screen reads in `.task(id: teacher.version)`.
  private(set) var version = 0
  /// Local ids the server has given its own ids for. A screen that keeps an id asks `current` before using it.
  private var rekeyed: [String: String] = [:]
  @ObservationIgnored private(set) var engine: Engine!
  /// The one way in to the teacher's classes (docs/data-api.md). The screens still asking `engine` themselves are crossing to it.
  var door: Door { Door(engine) }
  @ObservationIgnored let store: Store
  /// What the share sheet hands over, and is told of the classes.
  @ObservationIgnored let shelf: SharedShelf
  /// How each screen with something typed saves it. Asked before the app leaves the teacher's classes by itself.
  @ObservationIgnored var saveTyped: [String: @MainActor () async -> Void] = [:]
  @ObservationIgnored private let resources: Bundle
  @ObservationIgnored private var watching: Task<Void, Never>?
  /// The app is opening, or a sign-in is about to open it, so the loading screen shown meanwhile must not open it too.
  @ObservationIgnored private var isStarting = false
  /// The data layer of a sign-in the server ended, until it has stopped. Nobody else is let in before that.
  @ObservationIgnored var closing: Task<Void, Never>?
  /// The server ended the sign-in and the classes are closing, so that loading screen must not open them either.
  @ObservationIgnored private var isEnding = false
  /// The picker's list as it was last read.
  @ObservationIgnored private var listed: [Door.ClassChoice] = []
  @ObservationIgnored private let connection = NWPathMonitor()
  /// Whether the phone is online, once it has said. An engine started after that is told as it opens.
  @ObservationIgnored private var online: Bool?

  static let didNotOpen = "FullVision couldn't open. Close the app and open it again."

  var isDemo: Bool { account.state == .demo }
  /// Who is signed in. Nil in Demo Mode, and with nobody.
  var userID: String? { if case .signedIn(let session) = account.state { session.userID } else { nil } }
  /// The class on screen, for the door.
  var openClass: Door.ClassId? { classID.map(Door.ClassId.init(rawValue:)) }
  /// Words begun in Observe and not sent, by who began them: no other teacher is to see them.
  var unsent: [String: String] = [:]
  var className: String { classes.first { $0.id == classID }?.name ?? "" }

  /// `shelf`: tests hand over one of their own, by path (TeacherAppUITests).
  init(
    account: Account, store: Store, resources: Bundle = .main,
    shelf: SharedShelf = SharedShelf(
      folder: ProcessInfo.processInfo.environment["FV_SHELF"].map { URL(filePath: $0) })
  ) {
    self.account = account
    self.store = store
    self.shelf = shelf
    self.resources = resources
    engine = makeEngine()
    phase = account.state == .signedOut ? .signIn : .opening
    account.onNews = { [weak self] news in if news == .ended { Task { await self?.signInEnded() } } }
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
      savesMoved: { [weak self] in Task { @MainActor in await self?.read() } },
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
    guard phase == .opening, classID == nil, !isStarting, !isEnding else { return }
    await open()
  }

  /// Opens the data layer on the class last open, as the phone page does when it loads.
  func open() async {
    guard account.state != .signedOut else { return }
    isStarting = true
    defer { isStarting = false }
    phase = .opening
    let opening = engine
    do {
      try await engine.start()
      // Without setOnline's event: nothing waiting is sent before the classes are open.
      if let online { _ = try await engine.call("navigator.onLine = \(online)") }
      let opened =
        if !isDemo { try await door.openSignedIn() } else if try await door.isDemo() {
          try await door.openFullVision()
        } else { try await door.openDemo() }
      guard engine === opening else { return }  // the server ended the sign-in first
      classID = opened?.rawValue
      _ = try? await engine.call("FullVisionTeacher.opened()")
      await read()
      guard engine === opening else { return }
      phase = .open
      watch()
    } catch {
      guard engine === opening else { return }
      phase = (error as? Engine.Failure)?.isFull == true ? .full : .failed(Self.didNotOpen)
    }
  }

  func signedIn(_ session: TeacherSession) async {
    isStarting = true
    defer { isStarting = false }
    await closing?.value
    account.signedIn(session)
    phase = .opening
    let day = await deletionDay()
    guard userID == session.userID else { return }
    if let day {
      phase = .restore(day)
      return
    }
    await open()
  }

  /// The server ended the sign-in, so Sign In comes up, as on the phone page. The classes go from this phone. What waits to
  /// be sent stays, with what was still in a box, for this teacher's next sign-in and nobody else's.
  func signInEnded() async {
    guard !isEnding, let teacher = userID, let left = engine else { return }
    isEnding = true
    defer { isEnding = false }
    await saveAllTyped()
    // Signed out meanwhile, or the server took them back.
    guard engine === left, userID == teacher, account.hasEnded else { return }
    phase = .opening  // so nothing more is typed
    _ = try? await left.call("dispatchEvent(new Event('pagehide'))")
    // Before the sign-in goes: the app stopped here finds it ended again the next time, and does the rest.
    try? await door.forgetClasses()
    guard engine === left, userID == teacher else { return }
    let isOver = account.hasEnded
    if isOver {
      shelf.hideCourses()
      account.signOutHere()
    }
    reset()
    closing = Task {
      await left.stop()
      if isOver { await IconCount.clear() }
    }
    if !isOver { await open() }  // taken back at the last moment
  }

  func startDemo() async {
    await closing?.value
    account.startDemo()
    await open()
  }

  func switchClass(_ id: String) async {
    guard id != classID else { return }
    guard (try? await door.openClass(Door.ClassId(rawValue: id))) == true else { return }
    classID = id
    changed()
    await read()
  }

  /// Pull to refresh: the class read again from the server.
  func refresh() async {
    guard let classID else { return }
    try? await door.readClassAgain(Door.ClassId(rawValue: classID))
    await read()
  }

  /// A tap on the sync dot: a red one tries again at once.
  func tapDot() async {
    try? await door.trySavingAgain()
    await read()
  }

  /// What the screens show, read again.
  func read() async {
    let reading = engine
    guard let frame = try? await door.readFrame() else { return }
    await take(frame.classes ?? [])
    guard engine === reading else { return }
    if saving != frame.saving { saving = frame.saving }
    // Opened the first time with no internet, the app had no classes to open one of.
    if classID == nil { classID = frame.classId?.rawValue }
    guard let classID else { return }
    let work = try? await door.readWorkSummary(Door.ClassId(rawValue: classID))
    guard engine === reading else { return }
    toGrade = (work ?? nil).map { Int($0.toGrade) } ?? 0
  }

  /// The classes in use, by their own names: the bar has no room for the block before each.
  private func take(_ choices: [Door.ClassChoice]) async {
    let reading = engine
    guard choices != listed, let all = try? await door.readEveryClass(), engine === reading else { return }
    classes = all.filter { !$0.archived }.map { Course(id: $0.id.rawValue, name: $0.name) }
    listed = choices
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

  /// What is typed on any screen is saved.
  func saveAllTyped() async { for save in saveTyped.values { await save() } }

  /// Everything stops, with the sign-in and the work left as they are on this phone.
  func stop() async {
    watching?.cancel()
    connection.cancel()
    _ = try? await engine.call("dispatchEvent(new Event('pagehide'))")
    await engine.stop()
  }

  /// A fresh engine, as a web page loads fresh after sign-out: nothing of the last teacher stays in memory.
  func reset() {
    watching?.cancel()
    engine = makeEngine()
    (rekeyed, saveTyped) = ([:], [:])
    version += 1
    (classes, listed) = ([], [])
    classID = nil
    toGrade = 0
    saving = nil
    phase = account.state == .signedOut ? .signIn : .opening
  }
}
