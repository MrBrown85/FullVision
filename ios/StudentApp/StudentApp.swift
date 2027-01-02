import CoreSpotlight
import FullVisionKit
import Network
import SwiftUI
import UserNotifications

@main
struct StudentApp: App {
  @State private var session: Session
  private let taps: ReminderTaps

  init() {
    TypingInView.start()
    let session = Session()
    _session = State(initialValue: session)
    taps = ReminderTaps(session: session)
    UNUserNotificationCenter.current().delegate = taps
  }

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(session)
        .tint(.action)
        // The student page's corners. Apple's own are full pills, which FullVision does not use (Colin, Dec 6 and 18 2026).
        .buttonBorderShape(.roundedRectangle(radius: 12))
        .preferredColorScheme(.light)
    }
    .backgroundTask(.appRefresh(Session.refreshTask)) { await session.refreshInBackground() }
  }
}

/// The card, or the page of whoever is signed in.
struct RootView: View {
  @Environment(Session.self) private var session
  @Environment(\.scenePhase) private var phase

  var body: some View {
    Group {
      if let tooOld = session.mustUpdate {
        UpdateScreen(tooOld)
      } else {
        switch session.place {
        case .start: CardView()
        case .opening:
          LoadingScreen("Loading Page", lines: .student, opensApp: true)
        case .page(let page):
          if session.everyClass, page.reply.classes.count > 1 {
            AllClassesView(page: page)
          } else {
            MainView(page: page)
          }
        case .unreached: Unreached()
        }
      }
    }
    .task { await session.resume() }
    .task { await session.checkVersion() }
    // A widget's piece: fullvision://piece/<id>?class=<enrollment>.
    // A widget, the Hand In control or a reminder: fullvision://<place>/<id>?class=<enrollment> (Glance.link).
    // The phone's Camera read a card: https://fullvision.ca/s/#P3R8WDK4.
    .onOpenURL { url in
      Task { if let code = Session.card(in: url) { await session.scan(code) } else { await session.follow(url) } }
    }
    .modifier(ScannedCard())
    // Search on the phone found an assignment.
    .onContinueUserActivity(CSSearchableItemActionType) { activity in
      guard let link = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String, let url = URL(string: link)
      else { return }
      Task { await session.follow(url) }
    }
    .onChange(of: phase) {
      if phase == .background { session.planRefresh() }
      guard phase == .active else { return }
      Task { await session.checkVersion() }
      Task { await session.resume() }
      session.tryAgain()
      Task { await session.lookAgain() }
      Task { await session.pickUpShared() }
    }
    // On screen a moment before what is locked can be read.
    .onReceive(NotificationCenter.default.publisher(for: UIApplication.protectedDataDidBecomeAvailableNotification)) {
      _ in if phase == .active { Task { await session.resume() } }
    }
    .task { for await path in NWPathMonitor() where path.status == .satisfied { session.tryAgain() } }
  }
}

/// The page could not be asked for. The student is still signed in.
private struct Unreached: View {
  @Environment(Session.self) private var session

  var body: some View {
    ContentUnavailableView {
      Label("Page Not Loaded", systemImage: "wifi.exclamationmark")
    } description: {
      Text(Refusal().words)
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise") { Task { await session.resume() } }.buttonStyle(
        .borderedProminent)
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
    // The student page's four pictures (s/page-view.ts TABS), solid, as Apple draws a tab's.
    TabView(selection: $session.section) {
      Tab("Bulletins", image: "tab-bulletins", value: .bulletins) { BulletinsView(page: page).id(page.enrollment) }
        .badge(session.bulletins?.newCount ?? 0)
      Tab("Assignments", image: "tab-assignments", value: .assignments) {
        AssignmentsView(page: page).id(page.enrollment)
      }
      Tab("My Learning", image: "tab-learning", value: .learning) { LearningView(page: page).id(page.enrollment) }
        .badge(session.newCount)
      Tab("Reflect", image: "tab-reflect", value: .reflect) { ReflectView(page: page).id(page.enrollment) }
        .badge(session.reflections?.openCount ?? 0)
    }
    .tabBarMinimizeBehavior(.onScrollDown)
    .onChange(of: session.section) { Task { await session.lookAgain() } }
    .modifier(HandInSheet(page: page))
    .modifier(QuizSheet(page: page))
    .modifier(QuestionsSheet())
  }
}

private struct HandInSheet: ViewModifier {
  let page: ClassPage
  @Environment(Session.self) private var session

  func body(content: Content) -> some View {
    content.sheet(
      item: Binding {
        session.handIns?.showing
      } set: {
        session.handIns?.showing = $0
      }
    ) { handIn in
      if let piece = page.piece(handIn.piece) { HandInView(handIn: handIn, piece: piece) }
    }
  }
}

private struct QuizSheet: ViewModifier {
  let page: ClassPage
  @Environment(Session.self) private var session

  func body(content: Content) -> some View {
    content.sheet(
      item: Binding {
        session.quizzes?.open
      } set: {
        session.quizzes?.open = $0
      }
    ) { quiz in
      QuizView(quiz: quiz, top: page.piece(quiz.id))
    }
  }
}

private struct QuestionsSheet: ViewModifier {
  @Environment(Session.self) private var session

  func body(content: Content) -> some View {
    content.sheet(
      item: Binding {
        session.reflections?.answering
      } set: {
        session.reflections?.answering = $0
      }
    ) {
      QuestionsView(answering: $0)
    }
  }
}

/// A reminder shows while FullVision is open too, and tapping one opens its place.
final class ReminderTaps: NSObject, UNUserNotificationCenterDelegate, Sendable {
  private let session: Session

  init(session: Session) { self.session = session }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification
  ) async -> UNNotificationPresentationOptions { [.banner, .list, .sound] }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
    let info = response.notification.request.content.userInfo
    guard let piece = info["piece"] as? String, let enrollment = info["class"] as? String else { return }
    // A reminder opens its piece; a notice, the feedback that came back or Bulletins.
    await session.follow(Glance.link(piece, enrollment, info["place"] as? String ?? "piece"))
  }
}
