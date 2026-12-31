import Foundation

/// What FullVision and its share sheet (ios/TeacherShare) hand each other, in the folder their App Group shares, as the
/// students' apps do (ios/Shared/Shelf.swift). The app puts there the classes' assessments that take work, by title
/// only; the share sheet puts there the files shared onto one. Nothing leaves the phone from the share sheet.
nonisolated struct SharedShelf: Sendable {
  struct Course: Codable, Identifiable, Sendable {
    let id: String, name: String
    let assessments: [Assessment]
    /// Whose class it is. Nil in Demo Mode.
    var teacher: String?
  }
  struct Assessment: Codable, Identifiable, Sendable {
    let id: String, title: String
    /// "27 Not In · Due Dec 18"
    let line: String
  }

  /// Files shared onto an assessment, waiting for the app.
  struct Shared: Codable, Identifiable, Sendable {
    let id: String, course: String, assessment: String
    let at: Date
    var teacher: String?
  }

  let folder: URL

  /// `folder`: the App Group's own, unless a test gives one.
  init(folder: URL? = nil) {
    let group = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.ca.fullvision.teacher")
    self.folder = folder ?? (group ?? FileManager.default.temporaryDirectory).appending(path: "Shelf")
    try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
  }

  private var list: URL { folder.appending(path: "assessments.json") }
  private var inbox: URL { folder.appending(path: "Inbox") }
  private func tray(_ id: String) -> URL { inbox.appending(path: id, directoryHint: .isDirectory) }

  func courses() -> [Course] {
    (try? JSONDecoder().decode([Course].self, from: Data(contentsOf: list))) ?? []
  }

  /// The classes open in the app, and what `course` now has; the others' lists are kept.
  func set(_ course: Course, among open: [String]) {
    let all = courses().filter { $0.id != course.id && open.contains($0.id) } + [course]
    try? JSONEncoder().encode(all.sorted { $0.name < $1.name }).write(
      to: list, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  /// Nobody is signed in: the share sheet has no classes to show. What was shared already waits for its teacher.
  func hideCourses() { try? FileManager.default.removeItem(at: list) }

  /// `teacher` signed out: the list and anything of theirs waiting go. Another teacher's waits for them.
  func forget(_ teacher: String?) {
    hideCourses()
    let others = Set(waiting().filter { $0.teacher != nil && $0.teacher != teacher }.map(\.id))
    let all = (try? FileManager.default.contentsOfDirectory(atPath: inbox.path())) ?? []
    for id in all where !others.contains(id) { drop(id) }
  }

  // MARK: One share

  /// A new place for one share's files, filled before an assessment is picked.
  func tray() -> URL {
    let url = tray(UUID().uuidString)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
  }

  func put(_ tray: URL, on assessment: Assessment, of course: Course) throws {
    let shared = Shared(
      id: tray.lastPathComponent, course: course.id, assessment: assessment.id, at: Date(), teacher: course.teacher)
    try JSONEncoder().encode(shared).write(to: tray.appending(path: "shared.json"), options: .atomic)
  }

  func drop(_ id: String) { try? FileManager.default.removeItem(at: tray(id)) }

  /// What waits, oldest first. A tray never given an assessment, older than a day, is cleared away.
  func waiting() -> [Shared] {
    let ids = (try? FileManager.default.contentsOfDirectory(atPath: inbox.path())) ?? []
    return ids.compactMap { id -> Shared? in
      if let data = try? Data(contentsOf: tray(id).appending(path: "shared.json")) {
        return try? JSONDecoder().decode(Shared.self, from: data)
      }
      let made = try? tray(id).resourceValues(forKeys: [.creationDateKey]).creationDate
      if let made, made < Date().addingTimeInterval(-86_400) { drop(id) }
      return nil
    }.sorted { $0.at < $1.at }
  }

  /// Each file's bytes, in the order shared.
  func files(_ shared: Shared) -> [Data] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: tray(shared.id).path())) ?? []
    return names.filter { $0 != "shared.json" }.sorted().compactMap {
      try? Data(contentsOf: tray(shared.id).appending(path: $0))
    }
  }
}
