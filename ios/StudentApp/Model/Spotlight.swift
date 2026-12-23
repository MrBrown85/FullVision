@preconcurrency import CoreSpotlight
import Foundation

/// Search on the phone finds an assignment by its title (Colin, Dec 19): each class's work still to hand in, put in the
/// phone's own index on the phone, and opened from there on Assignments. Titles and due dates only; gone at Sign Out.
enum Spotlight {
  static func show(_ glance: Glance, real: Bool) {
    guard real else { return }
    let items = glance.items.map { item in
      let about = CSSearchableItemAttributeSet(contentType: .content)
      about.title = item.title
      about.contentDescription = [Glance.when(item, on: Date()), glance.course].joined(separator: " · ")
      about.keywords = [glance.course, "assignment", "homework"]
      return CSSearchableItem(
        uniqueIdentifier: Glance.link(item.id, glance.enrollment, "piece").absoluteString,
        domainIdentifier: glance.enrollment, attributeSet: about)
    }
    let index = CSSearchableIndex.default()
    index.deleteSearchableItems(withDomainIdentifiers: [glance.enrollment]) { _ in index.indexSearchableItems(items) }
  }

  static func forget() { CSSearchableIndex.default().deleteAllSearchableItems() }
}
