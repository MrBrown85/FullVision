import FullVisionKit
import SwiftUI
import TeacherKit

@main
struct TeacherApp: App {
  @State private var app: AppStart

  init() {
    TypingInView.start()
    // Tests open the app with a store of their own, by name (TeacherAppUITests), so each starts from nothing.
    let temp = FileManager.default.temporaryDirectory
    let url =
      ProcessInfo.processInfo.environment["FV_STORE"].map { temp.appending(path: "\($0)/store.sqlite") } ?? Store.url
    let app = AppStart(
      account: {
        let account = Account(keeper: Account.keychain)
        if ProcessInfo.processInfo.arguments.contains("-signedOut") { account.signOutHere() }
        return account
      }, store: { Store(url: url) })
    _app = State(initialValue: app)
  }

  var body: some Scene {
    WindowGroup {
      AppWindow(app: app)
        .tint(.action)
        .buttonBorderShape(.roundedRectangle(radius: 12))
        .preferredColorScheme(.light)
    }
    .backgroundTask(.appRefresh(IconCount.refresh)) { @MainActor in
      await app.checkVersion()
      app.open()
      if let teacher = app.teacher { await IconCount.refreshed(teacher) }
    }
  }
}

/// Sign In, the app opening, Restore Account, or the app itself.
struct RootView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Group {
      switch teacher.phase {
      case .signIn: SignInView()
      case .opening:
        LoadingScreen("Loading your classes", lines: .teacher, opensApp: true).task { await teacher.openOnce() }
      case .open: FrameView()
      case .restore(let day): RestoreView(day: day)
      case .full: StoreShut { Task { await teacher.open() } }
      case .failed(let words):
        DidNotLoad(title: words) { await teacher.open() }
      }
    }
    .animation(reduceMotion ? nil : .default, value: teacher.phase)
    .modifier(SharedWork())
  }
}

/// Restore Account: the account is set to be deleted; Restore keeps it, Continue Deletion signs out.
struct RestoreView: View {
  @Environment(Teacher.self) private var teacher
  let day: String
  @State private var said: Teacher.Restoring?
  @State private var isBusy = false

  var body: some View {
    Screen {
      Text("Restore Account").font(.title.bold()).padding(.top, 32)
      Card {
        VStack(alignment: .leading, spacing: 12) {
          if case .tooLate(let words) = said {
            Text(words)
            BigButton("Sign Out", systemImage: "rectangle.portrait.and.arrow.right", prominent: true) {
              Task { _ = await teacher.signOut(force: true) }
            }
          } else {
            Text("Your account is scheduled for deletion on \(day). Restore it now?")
            if case .failed(let words) = said { Message(text: words) }
            BigButton("Restore", systemImage: "arrow.uturn.backward", prominent: true) {
              isBusy = true
              Task {
                said = await teacher.restoreAccount()
                isBusy = false
              }
            }
            .disabled(isBusy)
            BigButton("Continue Deletion", systemImage: "trash") { Task { _ = await teacher.signOut(force: true) } }
          }
        }
      }
    }
  }
}
