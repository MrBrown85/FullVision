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
  }

  let enrollment: String
  let course: String
  let items: [Item]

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
    let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    return names.filter { $0.hasSuffix(".json") }.compactMap { name in
      (try? Data(contentsOf: folder.appending(path: name))).flatMap { try? JSONDecoder().decode(Glance.self, from: $0) }
    }
  }

  static func forget(in given: URL? = nil) { try? FileManager.default.removeItem(at: folder(given)) }
}
