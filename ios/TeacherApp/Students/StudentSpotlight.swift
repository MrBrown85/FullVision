@preconcurrency import CoreSpotlight
import Foundation
import Observation

/// Spotlight finds a student by name (Stage 3): the class's names, kept in the phone's own index on the phone, and
/// gone at Sign Out. A name opens that student's Profile.
enum StudentSpotlight {
  static let domain = "ca.fullvision.teacher.students"
  private static let prefix = "fv-student:"

  static func show(_ students: [StudentCard], course: String, cid: String?) {
    guard let cid else { return }
    let items = students.map { student in
      let about = CSSearchableItemAttributeSet(contentType: .content)
      about.title = student.name
      about.contentDescription = course
      about.keywords = [course, student.first, "student"]
      return CSSearchableItem(
        uniqueIdentifier: "\(prefix)\(cid):\(student.id)", domainIdentifier: domain, attributeSet: about)
    }
    let index = CSSearchableIndex.default()
    index.deleteSearchableItems(withDomainIdentifiers: [domain]) { _ in index.indexSearchableItems(items) }
  }

  /// Sign Out, and leaving Demo Mode: nothing of the class stays on the phone.
  static func forget() { CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [domain]) { _ in } }

  static func link(_ identifier: String) -> StudentLinks.Link? {
    guard identifier.hasPrefix(prefix) else { return nil }
    let parts = identifier.dropFirst(prefix.count).split(separator: ":", maxSplits: 1).map(String.init)
    return parts.count == 2 ? StudentLinks.Link(cid: parts[0], sid: parts[1]) : nil
  }
}

/// A student opened from outside the Students tab (Spotlight): the tab, once it is on screen, opens their Profile.
@MainActor @Observable
final class StudentLinks {
  static let shared = StudentLinks()

  struct Link: Equatable {
    let cid: String, sid: String
  }

  var pending: Link?

  func open(_ activity: NSUserActivity) {
    guard let id = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String,
      let link = StudentSpotlight.link(id)
    else { return }
    UserDefaults.standard.set("students", forKey: "td-mobile-tab")
    pending = link
  }
}
