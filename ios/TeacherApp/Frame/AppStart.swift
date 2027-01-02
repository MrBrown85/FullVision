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
  /// This app is too old to work: the Update screen is up, and nothing is open behind it.
  private(set) var mustUpdate: AppVersion?
  @ObservationIgnored private let account: () -> Account
  @ObservationIgnored private let store: () -> Store?
  @ObservationIgnored private let isUnlocked: () -> Bool
  @ObservationIgnored private let versions: () async -> Data?
  /// The app being put away, until it has stopped.
  @ObservationIgnored private var leaving: Task<Void, Never>?

  /// `account` and `store` are asked for again at each try.
  init(
    account: @escaping () -> Account, store: @escaping () -> Store?,
    isUnlocked: @escaping () -> Bool = { UIApplication.shared.isProtectedDataAvailable },
    versions: @escaping () async -> Data? = AppVersion.read
  ) {
    (self.account, self.store, self.isUnlocked, self.versions) = (account, store, isUnlocked, versions)
    // Too early to ask iOS whether the phone is locked: `open()` says why not, once there is a screen.
    _ = tryToOpen()
  }

  /// Tried as the app comes on screen, as the phone is unlocked, at each Background Refresh and by Try Again.
  func open() {
    guard mustUpdate == nil else { return }
    if let teacher { return teacher.account.unlocked() }
    let failed = tryToOpen()
    shut = isUnlocked() ? failed : nil
  }

  /// Asked as the app comes on screen and at each Background Refresh. Too old, the app is put away with what is unsent
  /// kept, and opens again once it isn't. The app never waits for the answer.
  func checkVersion() async {
    guard let tooOld = AppVersion.tooOld(await versions(), app: "teacher") else {
      // Not before it has stopped: two at once would write to one store.
      await leaving?.value
      guard mustUpdate != nil else { return }
      mustUpdate = nil
      return open()
    }
    guard mustUpdate == nil, leaving == nil else { return }
    leaving = Task {
      await teacher?.saveAllTyped()  // while its screens are still there
      let old = teacher
      (mustUpdate, teacher) = (tooOld, nil)
      await old?.stop()
    }
    await leaving?.value
    leaving = nil
  }

  /// The way on when the sign-in can't be read, for Sign In to take its place. Nothing kept on the phone is deleted: the
  /// data layer can't say all that is unsent without knowing whose it is, and it waits for them.
  func signOut() {
    guard let store = store() else {
      shut = .store
      return
    }
    let account = account()
    account.signOutHere()
    opened(account, store)
  }

  /// Opens the app if it can. What couldn't be opened, or nil.
  private func tryToOpen() -> Shut? {
    let account = account()
    guard account.isKnown else { return .signIn }
    guard let store = store() else { return .store }
    opened(account, store)
    return nil
  }

  private func opened(_ account: Account, _ store: Store) {
    CrashReports.start(
      dsn: "https://9f39b499781faa1a39607f208edb2cb8@o4511109636685824.ingest.de.sentry.io/4511300618747984",
      environment: "teacher-iphone")
    teacher = Teacher(account: account, store: store)
    shut = nil
  }
}

/// The app's window: the app, or why it isn't open.
struct AppWindow: View {
  let app: AppStart
  @Environment(\.scenePhase) private var scene

  var body: some View {
    Group {
      if let tooOld = app.mustUpdate {
        UpdateScreen(tooOld)
      } else if let teacher = app.teacher {
        RootView().environment(teacher)
      } else {
        switch app.shut {
        case .store: StoreShut(tryAgain: app.open)
        case .signIn: SignInShut(app: app)
        case nil: LoadingScreen("Loading your classes", lines: .teacher, opensApp: true)
        }
      }
    }
    .task {
      app.open()
      await app.checkVersion()
    }
    .onChange(of: scene) {
      guard scene == .active else { return }
      app.open()
      Task { await app.checkVersion() }
    }
    // On screen a moment before what is locked can be read.
    .onReceive(NotificationCenter.default.publisher(for: UIApplication.protectedDataDidBecomeAvailableNotification)) {
      _ in app.open()
    }
  }
}

/// The sign-in kept on this phone can't be read.
private struct SignInShut: View {
  let app: AppStart

  var body: some View {
    ContentUnavailableView {
      Text(Teacher.didNotOpen)
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise", action: app.open).buttonStyle(.borderedProminent)
      Button("Sign Out", systemImage: "rectangle.portrait.and.arrow.right", action: app.signOut)
    }
    .background(Color.page)
  }
}

/// The whole screen while the work kept on this phone can't be opened, or has no room to be.
struct StoreShut: View {
  let tryAgain: () -> Void

  var body: some View {
    ContentUnavailableView {
      Text("FullVision couldn’t open its saved work on this iPhone.")
    } description: {
      Text("Free up some storage, then try again.")
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise", action: tryAgain).buttonStyle(.borderedProminent)
    }
    .background(Color.page)
  }
}
