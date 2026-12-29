import FullVisionKit
import Foundation

/// Work the student pressed Hand In on, kept on the device until the server has it, so a lost connection or a closed
/// app still finishes it. Locked while the device is, in no backup, and emptied at every sign-out (ruling 138).
struct Outbox: Sendable {
  struct Kept: Codable {
    let request: String, enrollment: String, piece: String, title: String
    let way: Way, note: String, draft: Int?
    /// Did You Do It?, on the student's plan: yes, partly or no.
    var followed: String?
    var submission: String?, finishBy: Date?
    var pages: [Page]
  }
  struct Page: Codable {
    let id: UUID, width: Int, height: Int, from: String
    var file: String?, isUp: Bool
  }

  var folder = URL.applicationSupportDirectory.appending(path: "HandIns")

  /// Called again as the send goes on: pages already there are not written twice.
  func keep(_ kept: Kept, _ pages: [WorkPage]) {
    let place = folder.appending(path: kept.request)
    let files = FileManager.default
    guard (try? files.createDirectory(at: place, withIntermediateDirectories: true)) != nil else { return }
    var top = folder, values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? top.setResourceValues(values)
    for page in pages {
      for (name, data) in [(page.id.uuidString, page.jpeg), (page.id.uuidString + "-thumb", page.thumb)] {
        let url = place.appending(path: name)
        if !files.fileExists(atPath: url.path) {
          try? data.write(to: url, options: [.atomic, .completeFileProtection])
        }
      }
    }
    try? JSONEncoder().encode(kept).write(
      to: place.appending(path: "job"), options: [.atomic, .completeFileProtection])
  }

  /// What is waiting for this class, with its pages, however long it has waited. One with a page's file gone is
  /// let go; one with a page that can't be read, as when the phone locks meanwhile, waits.
  func waiting(_ enrollment: String) -> [(Kept, [WorkPage])] {
    let all = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    return all.compactMap { place in
      guard let data = try? Data(contentsOf: place.appending(path: "job")) else { return nil }
      guard let kept = try? JSONDecoder().decode(Kept.self, from: data) else {
        try? FileManager.default.removeItem(at: place)
        return nil
      }
      guard kept.enrollment == enrollment else { return nil }
      let pages = kept.pages.compactMap { page -> WorkPage? in
        guard let jpeg = try? Data(contentsOf: place.appending(path: page.id.uuidString)),
          let thumb = try? Data(contentsOf: place.appending(path: page.id.uuidString + "-thumb"))
        else { return nil }
        return WorkPage(
          id: page.id, jpeg: jpeg, thumb: thumb, width: page.width, height: page.height, from: page.from,
          file: page.file,
          isUp: page.isUp)
      }
      guard pages.count == kept.pages.count else {
        if !isWhole(kept, in: place) { drop(kept.request) }
        return nil
      }
      return (kept, pages)
    }
  }

  private func isWhole(_ kept: Kept, in place: URL) -> Bool {
    kept.pages.flatMap { [$0.id.uuidString, $0.id.uuidString + "-thumb"] }
      .allSatisfy { FileManager.default.fileExists(atPath: place.appending(path: $0).path) }
  }

  var isEmpty: Bool { ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).isEmpty }
  func drop(_ request: String) { try? FileManager.default.removeItem(at: folder.appending(path: request)) }
  func empty() { try? FileManager.default.removeItem(at: folder) }
}
