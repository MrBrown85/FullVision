import Foundation

/// What FullVision shows outside the app: each open class's work still to hand in, written by the app into the folder
/// its App Group shares, for the widgets, the app icon's number and the reminders. Titles and due dates only: no grade,
/// no feedback. Gone at Sign Out. Readable once the phone has been unlocked since it started, so a Lock Screen widget
/// can draw it; the widget hides the titles while the phone is locked.
struct Glance: Codable, Sendable, Equatable {
  /// One piece still to hand in.
  struct Item: Codable, Sendable, Hashable, Identifiable {
    enum Kind: String, Codable, Sendable { case revise, missing, due }
    let id: String
    let title: String
    let kind: Kind
    /// Its due date, or for a revision its Revise By, at noon; nil when it has none.
    let due: Date?
    let enrollment: String
    /// For a revision, the teacher's words on what to fix.
    var ask: String? = nil
    /// Your Plan From Last Time, the student's own words, when it goes on this piece.
    var plan: String? = nil
    /// It is handed in from the app: photos, a PDF or writing.
    var takes: Bool? = nil
  }

  /// The newest bulletin: the teacher's words and whether it is new. Its photo, when it is one, is kept beside.
  struct News: Codable, Sendable, Equatable {
    let id: String
    let body: String
    let at: Date?
    let new: Bool
    let photo: Bool
  }

  /// Work that came back and has not been opened. Its title only: never the result.
  struct Back: Codable, Sendable, Hashable, Identifiable {
    let id: String
    let title: String
    let enrollment: String
  }

  /// Reflections open to answer, and the one that closes first.
  struct Reflect: Codable, Sendable, Equatable {
    let open: Int
    let next: String?
    let closes: Date?
  }

  let enrollment: String
  let course: String
  let items: [Item]
  var news: News? = nil
  var back: [Back]? = nil
  var reflect: Reflect? = nil

  /// Kept on this phone beside the class: its newest bulletin's photo.
  static func photo(_ enrollment: String, in given: URL? = nil) -> URL {
    folder(given).appending(path: enrollment + ".jpg")
  }

  /// What still needs doing on `day`: revisions, Missing, and work due that day or before, or with no due date.
  static func toDo(_ items: [Item], on day: Date, calendar: Calendar = .current) -> [Item] {
    items.filter {
      $0.kind != .due || $0.due.map { calendar.startOfDay(for: $0) <= calendar.startOfDay(for: day) } ?? true
    }
  }

  /// Most urgent first: revisions, Missing, then by due date, with no due date last.
  static func sorted(_ items: [Item]) -> [Item] {
    items.enumerated().sorted { x, y in
      let (a, b) = (x.element, y.element)
      let rank: (Item) -> Int = { [.revise: 0, .missing: 1, .due: 2][$0.kind] ?? 2 }
      if rank(a) != rank(b) { return rank(a) < rank(b) }
      let (p, q) = (a.due ?? .distantFuture, b.due ?? .distantFuture)
      return p == q ? x.offset < y.offset : p < q
    }
    .map(\.element)
  }

  /// Its band's words, as Assignments says them, for the day shown.
  static func when(_ item: Item, on day: Date, calendar: Calendar = .current) -> String {
    switch item.kind {
    case .missing: return "Missing"
    case .revise:
      return item.due.map { "Revise by " + $0.formatted(.dateTime.weekday(.abbreviated)) } ?? "Needs Revision"
    case .due:
      guard let due = item.due else { return "No Due Date" }
      let days =
        calendar.dateComponents([.day], from: calendar.startOfDay(for: day), to: calendar.startOfDay(for: due))
        .day ?? 0
      switch days {
      case ..<0: return "Not Handed In Yet"
      case 0: return "Due Today"
      case 1: return "Due Tomorrow"
      case 2..<7: return "Due " + due.formatted(.dateTime.weekday(.wide))
      default: return "Due " + due.formatted(.dateTime.month(.abbreviated).day())
      }
    }
  }

  /// How much a widget asks to be on top of a stack at `at`: something due tomorrow, from 3 PM, high; something due
  /// today, until 3 PM, lower; otherwise nil.
  static func rank(_ at: Date, _ glances: [Glance], calendar: Calendar = .current) -> (score: Float, hours: Double)? {
    let dues = glances.flatMap(\.items).filter { $0.kind != .missing }.compactMap(\.due).map(calendar.startOfDay)
    let day = calendar.startOfDay(for: at)
    let afternoon = calendar.component(.hour, from: at) >= 15
    guard let tomorrow = calendar.date(byAdding: .day, value: 1, to: day) else { return nil }
    if afternoon, dues.contains(tomorrow) { return (100, 7) }
    if !afternoon, dues.contains(day) { return (50, 15) }
    return nil
  }

  /// fullvision://<place>/<id>?class=<enrollment>: the app opens there (StudentApp.swift, open(_:)). Places: piece,
  /// handin, feedback, bulletins, reflect, assignments.
  static func link(_ id: String?, _ enrollment: String?, _ place: String) -> URL {
    var parts = URLComponents()
    (parts.scheme, parts.host, parts.path) = ("fullvision", place, id.map { "/" + $0 } ?? "")
    parts.queryItems = enrollment.map { [URLQueryItem(name: "class", value: $0)] }
    return parts.url ?? URL(string: "fullvision://assignments")!
  }

  // MARK: Kept in the App Group

  static func folder(_ given: URL? = nil) -> URL {
    let group = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Shelf.group)
    return given ?? (group ?? FileManager.default.temporaryDirectory).appending(path: "Glance")
  }

  func write(to given: URL? = nil) {
    let folder = Self.folder(given)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let place = folder.appending(path: enrollment + ".json")
    try? JSONEncoder().encode(self).write(
      to: place, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  /// Every class kept, in the order they were last written.
  static func all(in given: URL? = nil) -> [Glance] {
    let folder = folder(given)
    let names = ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).sorted()
    return names.filter { $0.hasSuffix(".json") }.compactMap { name in
      (try? Data(contentsOf: folder.appending(path: name))).flatMap { try? JSONDecoder().decode(Glance.self, from: $0) }
    }
  }

  static func forget(in given: URL? = nil) { try? FileManager.default.removeItem(at: folder(given)) }
}
