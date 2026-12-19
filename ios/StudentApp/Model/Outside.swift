import Foundation
import Observation
import UserNotifications
import WidgetKit

/// FullVision outside the app, with no server (Colin, Dec 19): a reminder the afternoon before work is due, the To Do
/// count on the app's icon, and the widgets. Each class's work still to hand in is written to the App Group as a
/// Glance whenever its page is read; all of it goes at Sign Out.
@MainActor @Observable
final class Outside {
  /// The afternoon before, after school.
  static let remindAt = 16
  @ObservationIgnored private let center: UNUserNotificationCenter
  @ObservationIgnored private let folder: URL?
  private(set) var allowed: UNAuthorizationStatus = .notDetermined
  /// Whether iOS has said yet: the offer to turn reminders on waits for it, so it never flashes.
  private(set) var known = false

  /// Tests run inside the app on the simulator: there they keep to a folder of their own and leave the real
  /// reminders, number and widgets alone.
  @ObservationIgnored private let real: Bool

  init(center: UNUserNotificationCenter = .current(), folder: URL? = nil) {
    let testing = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
    self.center = center
    self.folder = folder ?? (testing ? URL.temporaryDirectory.appending(path: "Glance-" + UUID().uuidString) : nil)
    real = !testing
  }

  /// What the widgets read for a class: its pieces on Assignments that still need handing in.
  static func glance(_ page: ClassPage, waiting: (Piece) -> Bool) -> Glance {
    let items = (page.toDo + page.comingUp).compactMap { piece -> Glance.Item? in
      let group = page.group(of: piece, waiting: waiting(piece))
      guard group != .handedIn else { return nil }
      let kind: Glance.Item.Kind = group == .revise ? .revise : group == .missing ? .missing : .due
      let due = kind == .revise ? Day(piece.revision?.revise_by)?.date : piece.due?.date
      return Glance.Item(id: piece.id, title: piece.title, kind: kind, due: due, enrollment: page.enrollment)
    }
    return Glance(enrollment: page.enrollment, course: page.name, items: items)
  }

  /// A reminder at 4 PM the day before each due date still ahead, twenty a class at most (iOS keeps 64).
  static func reminders(_ glance: Glance, now: Date, calendar: Calendar = .current) -> [UNNotificationRequest] {
    let ahead = glance.items.filter { $0.kind != .missing }.compactMap { item -> (Glance.Item, Date)? in
      guard let due = item.due, let before = calendar.date(byAdding: .day, value: -1, to: due),
        let at = calendar.date(bySettingHour: remindAt, minute: 0, second: 0, of: before), at > now
      else { return nil }
      return (item, at)
    }
    return ahead.sorted { $0.1 < $1.1 }.prefix(20).map { item, at in
      let content = UNMutableNotificationContent()
      content.title = item.kind == .revise ? "Revision Due Tomorrow" : "Due Tomorrow"
      content.body = item.title + " · " + glance.course
      content.sound = .default
      content.threadIdentifier = glance.enrollment
      content.userInfo = ["piece": item.id, "class": glance.enrollment]
      let when = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: at)
      return UNNotificationRequest(
        identifier: "due.\(glance.enrollment).\(item.id)", content: content,
        trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false))
    }
  }

  /// The classes the widgets show.
  func kept() -> [String] { Glance.all(in: folder).map(\.enrollment) }

  /// How many need doing today across every class kept: the number on the app's icon.
  func count(now: Date = Date()) -> Int {
    Glance.all(in: folder).map { Glance.toDo($0.items, on: now).count }.reduce(0, +)
  }

  /// A class's page was read: its widgets, its reminders, and the icon's number follow.
  func show(_ glance: Glance) async {
    glance.write(to: folder)
    guard real else { return }
    WidgetCenter.shared.reloadAllTimelines()
    await refreshAllowed()
    guard allowed == .authorized else { return }
    let old = await center.pendingNotificationRequests().map(\.identifier)
      .filter { $0.hasPrefix("due.\(glance.enrollment).") }
    center.removePendingNotificationRequests(withIdentifiers: old)
    for request in Self.reminders(glance, now: Date()) { try? await center.add(request) }
    try? await center.setBadgeCount(count())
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
    guard real else { return }
    center.removeAllPendingNotificationRequests()
    center.removeAllDeliveredNotifications()
    let center = center
    Task { try? await center.setBadgeCount(0) }
    WidgetCenter.shared.reloadAllTimelines()
  }
}
