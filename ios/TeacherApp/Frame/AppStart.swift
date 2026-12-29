import FullVisionKit
import SwiftUI
import TeacherKit
import TeacherReports

/// The app, once this phone can say who is signed in and what is kept on it. iOS can start the app behind the lock,
/// where neither can be read: it waits, and opens once the phone is unlocked. Until then there is no data layer, so
/// nothing is written anywhere: work kept in any other store would not be found again.
@MainActor @Observable
final class AppStart {
  /// What couldn't be opened, on a phone that is not locked.
  enum Shut { case signIn, store }

  private(set) var teacher: Teacher?
  private(set) var shut: Shut?
  @ObservationIgnored private let account: () -> Account
  @ObservationIgnored private let store: () -> Store?
  @ObservationIgnored private let isUnlocked: () -> Bool

  /// `account` and `store` are asked for again at each try.
  init(
    account: @escaping () -> Account, store: @escaping () -> Store?,
    isUnlocked: @escaping () -> Bool = { UIApplication.shared.isProtectedDataAvailable }
  ) {
    (self.account, self.store, self.isUnlocked) = (account, store, isUnlocked)
    // Too early to ask iOS whether the phone is locked: `open()` says why not, once there is a screen.
    _ = tryToOpen()
  }

  /// Tried as the app comes on screen, as the phone is unlocked, at each Background Refresh and by Try Again.
  func open() {
    if let teacher { return teacher.account.unlocked() }
    let failed = tryToOpen()
    shut = isUnlocked() ? failed : nil
  }

  /// Opens the app if it can. What couldn't be opened, or nil.
  private func tryToOpen() -> Shut? {
    let account = account()
    guard account.isKnown else { return .signIn }
    guard let store = store() else { return .store }
    CrashReports.start(
      dsn: "https://9f39b499781faa1a39607f208edb2cb8@o4511109636685824.ingest.de.sentry.io/4511300618747984",
      environment: "teacher-iphone")
    teacher = Teacher(account: account, store: store)
    return nil
  }
}

/// The app's window: the app, or why it isn't open.
struct AppWindow: View {
  let app: AppStart
  @Environment(\.scenePhase) private var scene

  var body: some View {
    Group {
      if let teacher = app.teacher {
        RootView().environment(teacher)
      } else {
        switch app.shut {
        case .store: StoreShut(tryAgain: app.open)
        case .signIn: DidNotLoad(title: Teacher.didNotOpen) { app.open() }
        case nil: ProgressView("Loading your classes")
        }
      }
    }
    .task { app.open() }
    .onChange(of: scene) { if scene == .active { app.open() } }
    // On screen a moment before what is locked can be read.
    .onReceive(NotificationCenter.default.publisher(for: UIApplication.protectedDataDidBecomeAvailableNotification)) {
      _ in app.open()
    }
  }
}

/// The whole screen while the work kept on this phone can't be opened, in the Mac's words (TeacherDesk's StoreShut).
private struct StoreShut: View {
  let tryAgain: () -> Void

  var body: some View {
    ContentUnavailableView {
      Text("FullVision couldn’t open its saved work on this iPhone.")
    } description: {
      Text("Free up some disk space, then try again.")
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise", action: tryAgain).buttonStyle(.borderedProminent)
    }
    .background(Color.page)
  }
}
