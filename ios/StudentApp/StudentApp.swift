import SwiftUI

@main
struct StudentApp: App {
  @State private var session = Session()

  var body: some Scene {
    WindowGroup {
      MainView()
        .environment(session)
        .tint(.action)
        .preferredColorScheme(.light)
    }
  }
}

struct MainView: View {
  @Environment(Session.self) private var session

  var body: some View {
    @Bindable var session = session
    if let page = session.page {
      TabView(selection: $session.section) {
        Tab("Bulletins", systemImage: "text.rectangle.page", value: .bulletins) { NotBuilt(name: "Bulletins") }
        Tab("Assignments", systemImage: "checklist", value: .assignments) { AssignmentsView(page: page).id(page.enrollment) }
        Tab("My Learning", systemImage: "chart.bar.fill", value: .learning) { LearningView(page: page).id(page.enrollment) }
          .badge(session.newCount)
        Tab("Reflect", systemImage: "bubble.and.pencil", value: .reflect) { NotBuilt(name: "Reflect") }
      }
      .tabBarMinimizeBehavior(.onScrollDown)
    } else {
      ContentUnavailableView("Your Page Did Not Open", systemImage: "exclamationmark.triangle")
    }
  }
}

/// A tab whose stage has not come yet (docs/status/student-iphone-app.md). None may be left in a release.
private struct NotBuilt: View {
  let name: String

  var body: some View {
    NavigationStack {
      ContentUnavailableView("Not Built Yet", systemImage: "hammer").navigationTitle(name)
    }
  }
}
