import Foundation

/// What FullVision and its share sheet hand each other, in the folder their App Group shares. The app puts there the
/// open classes' pieces that take photos or PDFs; the share sheet puts there the files a student shared onto one of
/// them. Nothing leaves the phone from the share sheet: the app picks the files up into that piece's Check and Hand In
/// the next time it opens, and the student sends them from there.
struct Shelf: Sendable {
  static let group = "group.ca.fullvision.student"

  /// A piece that can take what is shared.
  struct Piece: Codable, Hashable, Identifiable, Sendable {
    let id: String, title: String, course: String, enrollment: String
    /// "Due Thu, Dec 24", or empty.
    let due: String
    /// Returned for revision: what is shared goes in as the revision.
    let revise: Bool
    let photos: Bool, files: Bool
  }

  /// Files shared onto a piece, waiting for the app.
  struct Shared: Codable, Identifiable, Sendable {
    let id: String, piece: String, title: String, enrollment: String
    let files: [String]
    let at: Date
  }

  let folder: URL

  /// `folder`: the App Group's own, unless a test gives one.
  init(folder: URL? = nil) {
    let group = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group)
    self.folder = folder ?? (group ?? FileManager.default.temporaryDirectory).appending(path: "Shelf")
    try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
  }

  private var list: URL { folder.appending(path: "pieces.json") }
  private var inbox: URL { folder.appending(path: "Inbox") }

  // MARK: The pieces, written by the app

  func pieces() -> [Piece] {
    guard let data = try? Data(contentsOf: list),
      let all = try? JSONDecoder().decode([String: [Piece]].self, from: data)
    else { return [] }
    return all.keys.sorted().flatMap { all[$0] ?? [] }
  }

  /// One class's pieces, the others kept.
  func set(_ pieces: [Piece], for enrollment: String) {
    var all = (try? JSONDecoder().decode([String: [Piece]].self, from: Data(contentsOf: list))) ?? [:]
    all[enrollment] = pieces
    try? JSONEncoder().encode(all).write(
      to: list, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  /// Signed out: the list and anything waiting go.
  func forget() {
    try? FileManager.default.removeItem(at: folder)
    try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
  }

  // MARK: What is shared, written by the share sheet

  /// A new place for one share's files, filled before the student picks a piece.
  func tray() -> URL {
    let url = inbox.appending(path: UUID().uuidString, directoryHint: .isDirectory)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
  }

  /// The files in `tray` go to `piece`.
  func put(_ tray: URL, on piece: Piece) throws {
    let files = try FileManager.default.contentsOfDirectory(atPath: tray.path()).filter { $0 != "shared.json" }.sorted {
      $0.localizedStandardCompare($1) == .orderedAscending
    }
    let shared = Shared(
      id: tray.lastPathComponent, piece: piece.id, title: piece.title, enrollment: piece.enrollment, files: files,
      at: Date())
    try JSONEncoder().encode(shared).write(to: tray.appending(path: "shared.json"), options: .atomic)
  }

  func drop(_ tray: URL) { try? FileManager.default.removeItem(at: tray) }

  // MARK: Picked up by the app

  /// What waits for one class, oldest first. A tray never given a piece, older than a day, is cleared away.
  func waiting(for enrollment: String) -> [Shared] {
    let trays =
      (try? FileManager.default.contentsOfDirectory(at: inbox, includingPropertiesForKeys: [.creationDateKey]))
      ?? []
    var found: [Shared] = []
    for tray in trays {
      if let data = try? Data(contentsOf: tray.appending(path: "shared.json")),
        let shared = try? JSONDecoder().decode(Shared.self, from: data)
      {
        if shared.enrollment == enrollment { found.append(shared) }
      } else if let made = try? tray.resourceValues(forKeys: [.creationDateKey]).creationDate,
        made < Date().addingTimeInterval(-86_400)
      {
        drop(tray)
      }
    }
    return found.sorted { $0.at < $1.at }
  }

  /// Each file's bytes, in the order shared.
  func files(_ shared: Shared) -> [Data] {
    shared.files.compactMap { try? Data(contentsOf: inbox.appending(path: shared.id).appending(path: $0)) }
  }

  func take(_ shared: Shared) { drop(inbox.appending(path: shared.id, directoryHint: .isDirectory)) }
}
