import BackgroundTasks
import Foundation

/// Background Refresh (Colin, Dec 19): a few times a day iOS wakes FullVision for a moment, and it reads each class's
/// page again so the widgets, the icon's number and the reminders are current without the app being opened. It asks the
/// server only what opening the app asks; when iOS wakes it is iOS's call, from how often the student opens the app.
extension Session {
  static let refreshTask = "ca.fullvision.student.refresh"

  /// Asks iOS for the next wake-up, no sooner than two hours from now.
  func planRefresh(now: Date = Date()) {
    guard demo == nil, signedIn != nil else { return }
    let request = BGAppRefreshTaskRequest(identifier: Self.refreshTask)
    request.earliestBeginDate = now.addingTimeInterval(2 * 60 * 60)
    try? BGTaskScheduler.shared.submit(request)
  }

  /// iOS woke the app: the open class is read as when the student looks back, and every other class the widgets show
  /// is read on its own, kept for offline too. A refusal here signs no one out; the app says so when it is opened.
  func refreshInBackground() async {
    defer { planRefresh() }
    guard demo == nil, let me = signedIn else { return }
    if page != nil {
      await lookAgain(force: true)
      await showOutside()
    }
    for enrollment in outside.kept() where enrollment != me.enrollment {
      await refresh(SignedIn(token: me.token, enrollment: enrollment))
    }
  }

  private func refresh(_ other: SignedIn) async {
    let server = server
    async let isIn = whatIsIn(server, other)
    guard let reply = try? await server.page(other), reply.results != nil else { return }
    let got = await isIn
    let page = ClassPage(reply: reply, today: .today, isIn: got)
    lastPages.keep(reply, page.isIn)
    await outside.show(Outside.glance(page) { _ in false })
  }
}
