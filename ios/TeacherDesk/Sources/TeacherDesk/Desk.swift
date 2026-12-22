import Foundation
import Network
import Observation
import TeacherKit

/// The open app: the door, the class on screen, and what every page needs to know. A screen reads what else it shows from
/// `door`, in `.task(id: desk.version)`. Nothing here works out a grade or a count.
@MainActor @Observable
public final class Desk {
  public enum Phase: Equatable { case opening, open, failed }

  public private(set) var phase = Phase.opening
  private(set) var classId: Door.ClassId?
  private(set) var classes: [Door.ClassChoice] = []
  private(set) var saving: Door.Saving?
  /// A class is on its way: the page takes no changes until it is here.
  private(set) var isLocked = false
  /// Whether the student list is open: the teacher's own choice, kept with their account.
  private(set) var isListOpen = true
  /// Goes up whenever something a screen reads has changed, here or on the server.
  private(set) var version = 0
  /// The page on screen, or the student opened from the list.
  var place = Place.page(.dashboard)
  /// Reset Demo Data has been chosen, and has to be answered.
  var isAskingReset = false

  let door: Door
  private let engine: Engine
  @ObservationIgnored private let connection = NWPathMonitor()

  /// `resources` holds door-pack.js, which the app's build makes (scripts/build-door-pack.mjs).
  public init(store: Store, resources: Bundle = .main) {
    let (changes, tell) = AsyncStream.makeStream(of: Void.self, bufferingPolicy: .bufferingNewest(1))
    engine = Engine(store: store, host: nil, resources: resources, pack: "door-pack", changed: { _, _ in tell.yield() })
    door = Door(engine)
    Task { [weak self] in
      for await _ in changes { await self?.changed() }
    }
  }

  /// Opens the class last open. The app opens in Demo Mode. TEMPORARY until 2027-06-30: signing in on the Mac comes next.
  /// A window closed and opened again finds it open already.
  public func open() async {
    guard phase != .open else { return }
    phase = .opening
    do {
      try await engine.start()
      watchConnection()
      _ = try await door.isDemo() ? door.openFullVision() : door.openDemo()
      await changed()
      isListOpen = (try? await door.readRosterOpen()) ?? true
      phase = .open
    } catch {
      phase = .failed
    }
  }

  /// The window is in front again: the open class is checked for news.
  public func shown() async {
    guard phase == .open else { return }
    _ = try? await engine.call("document.dispatchEvent(new Event('visibilitychange'))")
  }

  func keepList(open: Bool) async {
    isListOpen = open
    try? await door.setRosterOpen(open)
  }

  func openClass(_ id: Door.ClassId) async {
    guard id != classId else { return }
    if case .student = place { place = .page(.dashboard) }
    _ = try? await door.openClass(id)
    await changed()
  }

  func resetDemo() async {
    place = .page(.dashboard)
    try? await door.resetDemo()
    await changed()
  }

  private func changed() async {
    let now = try? await door.openClassId()
    let choices = if let now { try? await door.readPicker(now) } else { [Door.ClassChoice]() }
    let state = try? await door.readSaving()
    let locked = try? await door.isLocked()
    if classId != now { classId = now }
    if let choices, classes != choices { classes = choices }
    if let state, saving != state { saving = state }
    if let locked, isLocked != locked { isLocked = locked }
    version += 1
  }

  /// Says when the internet comes and goes, and once as the app starts.
  private func watchConnection() {
    guard connection.pathUpdateHandler == nil else { return }
    connection.pathUpdateHandler = { [engine] path in
      let online = path.status == .satisfied
      Task { try? await engine.call("FullVisionTeacher.setOnline(\(online))") }
    }
    connection.start(queue: .main)
  }
}

/// Where the teacher is.
enum Place: Hashable {
  case page(Page)
  case student(Door.StudentId)
}

/// The six pages, in the page switcher's order.
enum Page: String, CaseIterable, Identifiable {
  case dashboard, assignments, bulletins, observations, gradebook, reporting

  var id: Self { self }
  var name: String { rawValue.capitalized }
  /// Its address in today's FullVision.
  var path: String { self == .reporting ? "/reports" : "/" + rawValue }
}
