import Foundation

/// Answers the student has not sent, kept on the device so a closed app does not lose them. Locked while the device is,
/// in no backup, and gone once sent, once the reflection is no longer open, and at every sign-out (ruling 138).
struct Drafts: Sendable {
  var folder = URL.applicationSupportDirectory.appending(path: "Reflections")

  private func place(_ enrollment: String, _ id: String) -> URL { folder.appending(path: enrollment + "." + id) }

  func keep(_ answers: [String: Answer], _ enrollment: String, _ id: String) {
    guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else { return }
    var top = folder, values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? top.setResourceValues(values)
    try? JSONEncoder().encode(answers).write(to: place(enrollment, id), options: [.atomic, .completeFileProtection])
  }
  func read(_ enrollment: String, _ id: String) -> [String: Answer]? {
    (try? Data(contentsOf: place(enrollment, id))).flatMap { try? JSONDecoder().decode([String: Answer].self, from: $0) }
  }
  /// Lets go of this class's drafts but those of `open`.
  func keepOnly(_ open: Set<String>, _ enrollment: String) {
    for name in names where name.hasPrefix(enrollment + ".") && !open.contains(String(name.dropFirst(enrollment.count + 1))) {
      try? FileManager.default.removeItem(at: folder.appending(path: name))
    }
  }
  func drop(_ enrollment: String, _ id: String) { try? FileManager.default.removeItem(at: place(enrollment, id)) }
  var isEmpty: Bool { names.isEmpty }
  func empty() { try? FileManager.default.removeItem(at: folder) }

  private var names: [String] { (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? [] }
}
