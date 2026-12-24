import SwiftUI
import TeacherKit

/// Where a page will be. Until then it opens in today's FullVision, at the same class.
struct NotBuilt: View {
  let name: String
  let url: URL

  var body: some View {
    ContentUnavailableView {
      Text(name)
    } description: {
      Text("This page isn’t in the new FullVision yet.")
    } actions: {
      Link("Open It in Today’s FullVision", destination: url)
    }
    .safeAreaInset(edge: .top, spacing: 0) { OfflineLine() }
  }
}

extension NotBuilt {
  init(page: Page, classId: Door.ClassId) {
    self.init(name: page.name, url: Today.at(page.path, [URLQueryItem(name: "course", value: classId.rawValue)]))
  }
}
