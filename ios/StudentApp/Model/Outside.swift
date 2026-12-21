import Foundation
import Observation
import UIKit
import UserNotifications
import WidgetKit

/// FullVision outside the app, with no server (Colin, Dec 19): reminders before work is due and notices when work comes
/// back or a bulletin is posted, as the student chooses (Reminding), the To Do count on the app's icon, and the widgets. Each class's work still to hand in is written to the App Group as a
/// Glance whenever its page is read; all of it goes at Sign Out.
@MainActor @Observable
final class Outside {
  /// Tests run inside the app on the simulator.
  nonisolated static let testing = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
  @ObservationIgnored private let center: UNUserNotificationCenter
  @ObservationIgnored private let folder: URL?
  @ObservationIgnored private let store: UserDefaults
  /// The student's choices; changing them sets every class's reminders again.
  private(set) var choices: Reminding
  private(set) var allowed: UNAuthorizationStatus = .notDetermined
  /// Whether iOS has said yet: the offer to turn reminders on waits for it, so it never flashes.
  private(set) var known = false

  /// Tests run inside the app on the simulator: there they keep to a folder of their own and leave the real
  /// reminders, number and widgets alone.
  @ObservationIgnored private let real: Bool

  init(center: UNUserNotificationCenter = .current(), folder: URL? = nil, store: UserDefaults? = nil) {
    let testing = Self.testing
    self.center = center
    self.folder = folder ?? (testing ? URL.temporaryDirectory.appending(path: "Glance-" + UUID().uuidString) : nil)
    self.store = store ?? (testing ? UserDefaults(suiteName: "Outside-" + UUID().uuidString) ?? .standard : .standard)
    choices = Reminding.read(self.store)
    real = !testing
  }

  /// What the widgets read for a class: its pieces on Assignments that still need handing in.
  static func glance(_ page: ClassPage, waiting: (Piece) -> Bool) -> Glance {
    let items = (page.toDo + page.comingUp).compactMap { piece -> Glance.Item? in
      let group = page.group(of: piece, waiting: waiting(piece))
      guard group != .handedIn else { return nil }
      let kind: Glance.Item.Kind = group == .revise ? .revise : group == .missing ? .missing : .due
      let due = kind == .revise ? Day(piece.revision?.revise_by)?.date : piece.due?.date
      let ask = kind == .revise ? piece.revision?.what_to_fix.flatMap { $0.isEmpty ? nil : $0 } : nil
      return Glance.Item(
        id: piece.id, title: piece.title, kind: kind, due: due, enrollment: page.enrollment, ask: ask,
        plan: piece.plan?.text, takes: piece.takesWork)
    }
    return Glance(enrollment: page.enrollment, course: page.name, items: items)
  }

  /// What every class keeps for the widgets, which All Classes reads too.
  func glances() -> [Glance] { Glance.all(in: folder) }

  /// The classes the widgets show.
  func kept() -> [String] { Glance.all(in: folder).map(\.enrollment) }

  /// How many need doing today across every class kept: the number on the app's icon.
  func count(now: Date = Date()) -> Int {
    Glance.all(in: folder).map { Glance.toDo($0.items, on: now).count }.reduce(0, +)
  }

  /// A class's page was read: its widgets, its reminders, and the icon's number follow. What this read did not
  /// include (bulletins, returned work, Reflect) stays as it was; `photo` is the newest bulletin's, when it has one.
  func show(_ glance: Glance, photo: Data? = nil) async {
    var glance = glance
    let old = Glance.all(in: folder).first { $0.enrollment == glance.enrollment }
    if let old {
      glance.news = glance.news ?? old.news
      glance.back = glance.back ?? old.back
      glance.reflect = glance.reflect ?? old.reflect
    }
    let place = Glance.photo(glance.enrollment, in: folder)
    if let photo {
      try? photo.write(to: place, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    } else if glance.news?.photo != true {
      try? FileManager.default.removeItem(at: place)
    }
    glance.write(to: folder)
    Spotlight.show(glance, real: real)
    guard real else { return }
    WidgetCenter.shared.reloadAllTimelines()
    await refreshAllowed()
    guard allowed == .authorized else { return }
    await schedule(glance)
    // A notice only when FullVision is not open (Background Refresh): open, the student sees it already.
    if UIApplication.shared.applicationState == .background {
      for request in choices.notices(glance, since: old) { try? await center.add(request) }
    }
    try? await center.setBadgeCount(count())
  }

  private func schedule(_ glance: Glance) async {
    let mine = ["due.", "today."].map { $0 + glance.enrollment + "." }
    let old = await center.pendingNotificationRequests().map(\.identifier)
      .filter { id in mine.contains { id.hasPrefix($0) } }
    center.removePendingNotificationRequests(withIdentifiers: old)
    for request in choices.reminders(glance, now: Date()) { try? await center.add(request) }
  }

  /// The student changed a choice: every class's reminders follow.
  func choose(_ new: Reminding) {
    guard new != choices else { return }
    choices = new
    new.write(store)
    guard real, allowed == .authorized else { return }
    let glances = Glance.all(in: folder)
    Task { for glance in glances { await schedule(glance) } }
  }

  /// Asks iOS once, from the student's own tap.
  func ask() async -> Bool {
    let yes = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    await refreshAllowed()
    return yes
  }

  func refreshAllowed() async {
    allowed = await center.notificationSettings().authorizationStatus
    known = true
  }

  /// Sign Out: nothing of the student is left outside the app.
  func forget() {
    Glance.forget(in: folder)
    choices = Reminding()
    store.removeObject(forKey: Reminding.key)
    guard real else { return }
    Spotlight.forget()
    center.removeAllPendingNotificationRequests()
    center.removeAllDeliveredNotifications()
    let center = center
    Task { try? await center.setBadgeCount(0) }
    WidgetCenter.shared.reloadAllTimelines()
  }
}
