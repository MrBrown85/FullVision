import Foundation

/// A day as the class has it. Days are read in BC time, as the server reads a class with no time zone of its own.
struct Day: Comparable, Hashable {
  let date: Date  // noon, so a clock change never moves the day

  static let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "America/Vancouver")!
    return calendar
  }()

  init(_ moment: Date) { date = Self.calendar.date(bySettingHour: 12, minute: 0, second: 0, of: moment)! }

  /// "2026-12-18", or a moment such as "2026-12-12T20:15:00Z".
  init?(_ text: String?) {
    guard let text, !text.isEmpty else { return nil }
    if text.count > 10, let moment = Self.moment(text) {
      self.init(moment)
      return
    }
    let parts = text.prefix(10).split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    let wanted = DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12)
    guard let date = Self.calendar.date(from: wanted) else { return nil }
    self.init(date)
  }

  /// "Dec 4, 12:11 PM"
  static func withTime(_ moment: Date) -> String {
    Day(moment).short + ", " + time(moment)
  }
  /// "12:11 PM"
  static func time(_ moment: Date) -> String {
    let time = Date.FormatStyle(locale: Locale(identifier: "en_CA"), calendar: calendar, timeZone: calendar.timeZone)
    return moment.formatted(time.hour().minute())
  }

  static func moment(_ text: String?) -> Date? {
    guard let text else { return nil }
    return (try? Date(text, strategy: .iso8601))
      ?? (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
  }

  static var today: Day { Day(Date()) }

  func days(from other: Day) -> Int { Self.calendar.dateComponents([.day], from: other.date, to: date).day ?? 0 }
  func adding(_ days: Int) -> Day { Day(Self.calendar.date(byAdding: .day, value: days, to: date)!) }

  /// "Dec 13"
  var short: String { date.formatted(Self.style.month(.abbreviated).day()) }
  /// "Fri, Dec 18"
  var withWeekday: String { date.formatted(Self.style.weekday(.abbreviated).month(.abbreviated).day()) }
  /// "September"
  var month: String { date.formatted(Self.style.month(.wide)) }
  /// "Tuesday"
  var weekday: String { date.formatted(Self.style.weekday(.wide)) }
  /// "March 14, 2013"
  var long: String { date.formatted(Self.style.month(.wide).day().year()) }
  /// "2026-12-18"
  var iso: String {
    date.formatted(.iso8601.year().month().day().dateSeparator(.dash).timeZone(separator: .omitted)).prefix(10)
      .description
  }

  private static let style = Date.FormatStyle(
    locale: Locale(identifier: "en_US"), calendar: calendar, timeZone: calendar.timeZone)

  static func < (a: Day, b: Day) -> Bool { a.date < b.date }
}
