import FullVisionKit
import SwiftUI
import TeacherDesk
import TeacherKit
import TeacherReports

/// One app: an iPhone shows its own screens, and an iPad the large ones the Mac shows
/// (docs/decisions/2026-12-20-one-teacher-app-iphone-ipad-mac.md).
@main
enum Start {
  @MainActor
  static func main() {
    if UIDevice.current.userInterfaceIdiom == .pad { PadApp.main() } else { TeacherApp.main() }
  }
}

struct TeacherApp: App {
  @State private var teacher: Teacher

  init() {
    CrashReports.start(
      dsn: "https://9f39b499781faa1a39607f208edb2cb8@o4511109636685824.ingest.de.sentry.io/4511300618747984",
      environment: "teacher-iphone")
    TypingInView.start()
    // Tests open the app with a store of their own, by name (TeacherAppUITests), so each starts from nothing.
    let temp = FileManager.default.temporaryDirectory
    let url =
      ProcessInfo.processInfo.environment["FV_STORE"].map { temp.appending(path: "\($0)/store.sqlite") } ?? Store.url
    let store = Store(url: url) ?? Store(url: temp.appending(path: "store.sqlite"))!
    let account = Account()
    if ProcessInfo.processInfo.arguments.contains("-signedOut") { account.signOutHere() }
    _teacher = State(initialValue: Teacher(account: account, store: store))
  }

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(teacher)
        .tint(.action)
        .buttonBorderShape(.roundedRectangle(radius: 12))
        .preferredColorScheme(.light)
    }
    .backgroundTask(.appRefresh(IconCount.refresh)) { await IconCount.refreshed(teacher) }
  }
}

/// The large screens (TeacherDesk), opened as TeacherMac opens them.
struct PadApp: App {
  @State private var desk: Desk

  init() {
    DeskReports.start()
    // Tests open it with a store of their own, as they do TeacherApp.
    let temp = FileManager.default.temporaryDirectory
    let tests = ProcessInfo.processInfo.environment["FV_STORE"].map { temp.appending(path: $0) }
    let store = Store(url: tests?.appending(path: "store.sqlite") ?? Store.url)
    let demo = Store(url: tests?.appending(path: "Demo/store.sqlite") ?? Store.demo)
    let account = Account(server: URLSession(configuration: .ephemeral))
    if ProcessInfo.processInfo.arguments.contains("-signedOut") { account.signOutHere() }
    _desk = State(
      initialValue: Desk(
        account: account, store: store ?? Store(url: temp.appending(path: "store.sqlite"))!,
        demo: demo ?? Store(url: temp.appending(path: "Demo/store.sqlite"))!))
  }

  var body: some Scene { WindowGroup { PadWindow(desk: desk) } }
}

/// Sign In, the app opening, Restore Account, or the app itself.
struct RootView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Group {
      switch teacher.phase {
      case .signIn: SignInView()
      case .opening: ProgressView("Loading your classes").task { await teacher.openOnce() }
      case .open: FrameView()
      case .restore(let day): RestoreView(day: day)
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

  var body: some View {
    Screen {
      Text("Restore Account").font(.title.bold()).padding(.top, 32)
      Card {
        VStack(alignment: .leading, spacing: 12) {
          Text("Your account is scheduled for deletion on \(day). Restore it now?")
          BigButton("Restore", systemImage: "arrow.uturn.backward", prominent: true) {
            Task { await teacher.restoreAccount() }
          }
          BigButton("Continue Deletion", systemImage: "trash") { Task { _ = await teacher.signOut(force: true) } }
        }
      }
    }
  }
}
