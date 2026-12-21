import Foundation
import UserNotifications

/// The student's choices for reminders and notices (Colin, Dec 21): when the reminder comes, a second one the morning
/// work is due, a notice when work comes back or a bulletin is posted, and classes to leave out. Kept on the phone
/// only, and gone at Sign Out.
struct Reminding: Codable, Equatable, Sendable {
  /// Minutes after midnight.
  var dayBefore: Int? = 16 * 60
  var morningOf: Int?
  var cameBack = true
  var bulletins = true
  /// Classes (enrollments) with no reminders or notices.
  var quiet: Set<String> = []

  static let key = "reminding"

  static func read(_ store: UserDefaults) -> Reminding {
    store.data(forKey: key).flatMap { try? JSONDecoder().decode(Reminding.self, from: $0) } ?? Reminding()
  }

  func write(_ store: UserDefaults) {
    store.set(try? JSONEncoder().encode(self), forKey: Self.key)
  }

  func isQuiet(_ enrollment: String) -> Bool { quiet.contains(enrollment) }

  /// The reminders for a class's work still ahead: the day before and the morning it is due, as chosen, twenty a class
  /// at most (iOS keeps 64).
  func reminders(_ glance: Glance, now: Date, calendar: Calendar = .current) -> [UNNotificationRequest] {
    guard !isQuiet(glance.enrollment) else { return [] }
    // The day before is "due", the morning of is "today": each has its own reminder per piece.
    let times = [
      dayBefore.map { Moment(item: nil, at: $0, today: false) }, morningOf.map { Moment(at: $0, today: true) },
    ]
    .compactMap { $0 }
    let ahead = glance.items.filter { $0.kind != .missing }.flatMap { item in
      times.compactMap { time -> Moment? in
        guard let due = item.due, let day = calendar.date(byAdding: .day, value: time.today ? 0 : -1, to: due),
          let at = calendar.date(bySettingHour: time.at / 60, minute: time.at % 60, second: 0, of: day), at > now
        else { return nil }
        return Moment(item: item, when: at, at: time.at, today: time.today)
      }
    }
    return ahead.sorted { $0.when < $1.when }.prefix(20).compactMap { moment in
      guard let item = moment.item else { return nil }
      let content = UNMutableNotificationContent()
      let revision = item.kind == .revise
      content.title =
        moment.today
        ? (revision ? "Revision Due Today" : "Due Today") : (revision ? "Revision Due Tomorrow" : "Due Tomorrow")
      content.body = item.title + " · " + glance.course
      content.sound = .default
      content.threadIdentifier = glance.enrollment
      content.userInfo = ["piece": item.id, "class": glance.enrollment]
      let when = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: moment.when)
      return UNNotificationRequest(
        identifier: "\(moment.today ? "today" : "due").\(glance.enrollment).\(item.id)", content: content,
        trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false))
    }
  }

  /// One reminder: which piece, when, and whether it is the morning it is due.
  private struct Moment {
    var item: Glance.Item?
    var when = Date.distantPast
    let at: Int
    let today: Bool
  }

  /// What is new since the class was last shown, as notices to give now: work that came back (its title only, never
  /// the result) and the newest bulletin, if it is unseen and was not there before. Nothing the first time a class is
  /// shown, so turning this on never brings a pile of old ones.
  func notices(_ glance: Glance, since old: Glance?) -> [UNNotificationRequest] {
    guard let old, !isQuiet(glance.enrollment) else { return [] }
    var out: [UNNotificationRequest] = []
    if cameBack, let back = glance.back, let before = old.back {
      let known = Set(before.map(\.id))
      for piece in back where !known.contains(piece.id) {
        out.append(
          notice(
            "back.\(piece.id)", "Work Came Back", piece.title + " · " + glance.course, glance.enrollment,
            ["piece": piece.id, "place": "feedback"]))
      }
    }
    if bulletins, let news = glance.news, news.new, news.id != old.news?.id {
      let words = news.body.trimmingCharacters(in: .whitespacesAndNewlines)
      out.append(
        notice(
          "news.\(news.id)", "New Bulletin · " + glance.course,
          words.isEmpty ? "Your teacher posted a bulletin." : words,
          glance.enrollment, ["piece": news.id, "place": "bulletins"]))
    }
    return out
  }

  private func notice(_ id: String, _ title: String, _ body: String, _ enrollment: String, _ info: [String: String])
    -> UNNotificationRequest
  {
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = body
    content.sound = .default
    content.threadIdentifier = enrollment
    content.userInfo = info.merging(["class": enrollment]) { a, _ in a }
    return UNNotificationRequest(identifier: id, content: content, trigger: nil)
  }
}
