import SwiftUI

@main
struct StudentApp: App {
  @State private var session: Session

  init() {
    Keychain().forgetIfReinstalled()
    _session = State(initialValue: Session())
  }

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(session)
        .tint(.action)
        .preferredColorScheme(.light)
    }
  }
}

/// The card, or the page of whoever is signed in.
struct RootView: View {
  @Environment(Session.self) private var session
  @Environment(\.scenePhase) private var phase

  var body: some View {
    Group {
      switch session.place {
      case .start: CardView()
      case .opening: ProgressView("Opening Your Page…").frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.page)
      case .page(let page): MainView(page: page)
      case .unreached: Unreached()
      }
    }
    .task { await session.resume() }
    .onChange(of: phase) { if phase == .active { Task { await session.lookAgain() } } }
  }
}

/// The page could not be asked for. The student is still signed in.
private struct Unreached: View {
  @Environment(Session.self) private var session

  var body: some View {
    ContentUnavailableView {
      Label("Your Page Did Not Open", systemImage: "wifi.exclamationmark")
    } description: {
      Text(Refusal().words)
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise") { Task { await session.resume() } }.buttonStyle(.borderedProminent)
      SignOutButton()
    }
    .background(Color.page)
  }
}

struct MainView: View {
  let page: ClassPage
  @Environment(Session.self) private var session

  var body: some View {
    @Bindable var session = session
    TabView(selection: $session.section) {
      Tab("Bulletins", systemImage: "text.rectangle.page", value: .bulletins) { NotBuilt(name: "Bulletins") }
      Tab("Assignments", systemImage: "checklist", value: .assignments) { AssignmentsView(page: page).id(page.enrollment) }
      Tab("My Learning", systemImage: "chart.bar.fill", value: .learning) { LearningView(page: page).id(page.enrollment) }
        .badge(session.newCount)
      Tab("Reflect", systemImage: "bubble.and.pencil", value: .reflect) { NotBuilt(name: "Reflect") }
    }
    .tabBarMinimizeBehavior(.onScrollDown)
    .onChange(of: session.section) { Task { await session.lookAgain() } }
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
