import Foundation

/// Answers the student has not sent, kept on the device so a closed app does not lose them. Locked while the device is,
/// in no backup, and gone once sent, once the reflection is no longer open, and at every sign-out (ruling 138).
/// `Drafts(folder: Drafts.quizzes)` holds a quiz's answers not yet saved, the same way, until they are.
struct Drafts: Sendable {
  static let quizzes = URL.applicationSupportDirectory.appending(path: "Quizzes")
  var folder = URL.applicationSupportDirectory.appending(path: "Reflections")

  private func place(_ enrollment: String, _ id: String) -> URL { folder.appending(path: enrollment + "." + id) }

  func keep(_ answers: some Encodable, _ enrollment: String, _ id: String) {
    guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else {
      return
    }
    var top = folder, values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? top.setResourceValues(values)
    try? JSONEncoder().encode(answers).write(to: place(enrollment, id), options: [.atomic, .completeFileProtection])
  }
  func read(_ enrollment: String, _ id: String) -> [String: Answer]? { read(enrollment, id, as: [String: Answer].self) }
  func read<T: Decodable>(_ enrollment: String, _ id: String, as: T.Type) -> T? {
    (try? Data(contentsOf: place(enrollment, id))).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
  }
  /// Lets go of this class's drafts but those of `open`.
  func keepOnly(_ open: Set<String>, _ enrollment: String) {
    for name in names
    where name.hasPrefix(enrollment + ".") && !open.contains(String(name.dropFirst(enrollment.count + 1))) {
      try? FileManager.default.removeItem(at: folder.appending(path: name))
    }
  }
  /// What this class has a draft of.
  func kept(_ enrollment: String) -> [String] {
    names.filter { $0.hasPrefix(enrollment + ".") }.map { String($0.dropFirst(enrollment.count + 1)) }
  }
  func drop(_ enrollment: String, _ id: String) { try? FileManager.default.removeItem(at: place(enrollment, id)) }
  var isEmpty: Bool { names.isEmpty }
  func empty() { try? FileManager.default.removeItem(at: folder) }

  private var names: [String] { (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? [] }
}
