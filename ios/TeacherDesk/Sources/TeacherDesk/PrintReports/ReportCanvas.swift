import SwiftUI
import TeacherKit
import WebKit

/// The comments changed on one report's pages and not saved.
struct KeptDrafts: Encodable {
  let report: Double
  let drafts: [Rules.CommentDraft]
}

/// The pages of Print Reports, and all that is done on them: the web's own (features/print-reports/web/OnMac.tsx), in a
/// web view given what the engine holds of the class (data-api/previewMemory.ts). It has no network. What it saves the
/// engine saves, and what it hasn't got the engine reads.
@MainActor
final class ReportCanvas: NSObject {
  let view: WKWebView
  /// What the pages say of themselves after each change.
  var told: @MainActor (Rules.PrintPageState) -> Void = { _ in }
  /// The Mac ended the process the pages are drawn in, or they couldn't be opened.
  var lost: @MainActor () -> Void = {}
  private let desk: Desk
  private let classId: Door.ClassId
  private var loaded: CheckedContinuation<Bool, Never>?
  /// How many of the pages' saves the engine has done.
  private var saved = 0
  private(set) var isOpen = false
  /// Its empty page and what draws on it, asked for before the tab was.
  private var ready: Task<String?, Never>?

  private static let page = "report-canvas"

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    let set = WKWebViewConfiguration()
    // Nothing of it stays on this Mac.
    set.websiteDataStore = .nonPersistent()
    // The class is laid out while the pages are behind something, and no slower.
    set.preferences.inactiveSchedulingPolicy = .none
    view = WKWebView(frame: .zero, configuration: set)
    super.init()
    // The page behind the sheets is the app's own.
    view.underPageBackgroundColor = .clear
    set.userContentController.addScriptMessageHandler(Hearing(self), contentWorld: .page, name: "reports")
    view.navigationDelegate = self
  }

  /// Gets the empty page ready while the teacher is elsewhere in Reporting. It is given nothing of the class until it
  /// opens, so what shows is always the class as it is then.
  func warm() {
    if ready == nil { ready = Task { await readPage() } }
  }

  private func readPage() async -> String? {
    guard let page = desk.resources.url(forResource: Self.page, withExtension: "html"),
      let file = desk.resources.url(forResource: Self.page, withExtension: "js"), await load(page)
    else { return nil }
    return await Task.detached { try? String(contentsOf: file, encoding: .utf8) }.value
  }

  /// `typed`: the comments changed on these pages before and not saved, by report.
  func open(_ asked: Rules.ReportsAsked, typed: [KeptDrafts]) async {
    warm()
    let script = await ready?.value
    // Opened again, it starts from an empty page again.
    ready = nil
    guard let script, let memory = try? await desk.door.takePreview(classId) else { return lost() }
    do {
      // The data layer reads these as it starts.
      try await call("for (const key in copies) localStorage.setItem(key, copies[key])", ["copies": copies])
      _ = try await view.evaluateJavaScript(script + "\n;0")
      try await call(
        "openReports(JSON.parse(memory), classId, JSON.parse(asked), JSON.parse(typed))",
        ["memory": memory, "classId": classId.rawValue, "asked": text(asked), "typed": text(typed)])
      isOpen = true
    } catch { lost() }
  }

  /// The engine has changed. Not while a save of the pages' own is on its way there: that says so again once it is in.
  func refresh() async {
    guard isOpen, let sent = try? await call("return sentSoFar()") as? Int, sent == saved,
      let memory = try? await desk.door.takePreview(classId)
    else { return }
    _ = try? await call("giveReports(JSON.parse(memory), sent)", ["memory": memory, "sent": sent])
  }

  func ask(_ asked: Rules.ReportsAsked) async {
    guard isOpen else { return }
    _ = try? await call("askReports(JSON.parse(asked))", ["asked": text(asked)])
  }

  /// A printed copy in place of the reports as they are now. '' goes back to them.
  func show(copy: String) async {
    _ = try? await call("showCopy(copy ? JSON.parse(copy) : null)", ["copy": copy])
  }

  /// The pages are going. What is being typed on them is saved first, and has gone to the engine once this answers.
  func leave() async {
    guard isOpen else { return }
    _ = try? await call("leaveReports()")
    for _ in 0..<100 {
      guard let sent = try? await call("return sentSoFar()") as? Int, sent != saved else { return }
      try? await Task.sleep(for: .milliseconds(20))
    }
  }

  /// Does one thing on the pages (web/macDoing.ts).
  /// A box on the pages has the keyboard.
  func isTypedIn() async -> Bool {
    guard isOpen, (view.window?.firstResponder as? NSView)?.isDescendant(of: view) == true else { return false }
    return (try? await call("return document.activeElement?.matches('textarea, input') === true")) as? Bool == true
  }

  @discardableResult
  func does(_ name: String, _ asked: [String] = []) async -> String? {
    guard isOpen else { return nil }
    let answer = try? await call("return String(doReports(name, asked) ?? '')", ["name": name, "asked": asked])
    return answer as? String
  }

  @discardableResult
  private func call(_ script: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
    try await view.callAsyncJavaScript(script, arguments: arguments, contentWorld: .page)
  }

  private func text(_ asked: some Encodable) -> String {
    (try? JSONEncoder().encode(asked)).flatMap { String(bytes: $0, encoding: .utf8) } ?? "{}"
  }

  /// What this Mac keeps of the class, and nothing of another's.
  private var copies: [String: String] {
    let others = desk.classes.map(\.id.rawValue).filter { $0 != classId.rawValue }
    return desk.store.all(startingWith: "").filter { copy in
      (copy.key.hasPrefix("gb-") || copy.key.hasPrefix("fv-")) && !others.contains { copy.key.contains($0) }
    }
  }

  private func load(_ page: URL) async -> Bool {
    await withCheckedContinuation {
      loaded = $0
      view.loadFileURL(page, allowingReadAccessTo: page)
    }
  }

  private func answerLoad(_ isLoaded: Bool) {
    loaded?.resume(returning: isLoaded)
    loaded = nil
  }

  fileprivate func hear(_ kind: String, _ name: String, _ asked: String) async -> String? {
    switch kind {
    case "state":
      if let state = try? JSONDecoder().decode(Rules.PrintPageState.self, from: Data(asked.utf8)) { told(state) }
      return nil
    case "save":
      try? await desk.door.savedOnPages(name, asked: asked)
      saved += 1
      return nil
    default: return (try? await desk.door.readForPages(classId, name: name, asked: asked)) ?? "null"
    }
  }
}

/// The page holds what answers it, which must not hold the pages.
private final class Hearing: NSObject, WKScriptMessageHandlerWithReply {
  weak var canvas: ReportCanvas?

  init(_ canvas: ReportCanvas) { self.canvas = canvas }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    guard let body = message.body as? [String: String], let kind = body["kind"], let name = body["name"],
      let asked = body["asked"]
    else { return (nil, nil) }
    return (await canvas?.hear(kind, name, asked), nil)
  }
}

extension ReportCanvas: WKNavigationDelegate {
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation) { answerLoad(true) }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation, withError error: any Error) { answerLoad(false) }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation, withError error: any Error
  ) { answerLoad(false) }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    answerLoad(false)
    (isOpen, ready) = (false, nil)
    lost()
  }

  /// It goes nowhere but its own page.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    action.request.url?.isFileURL == true ? .allow : .cancel
  }
}

struct CanvasShown: NSViewRepresentable {
  let canvas: ReportCanvas

  func makeNSView(context: Context) -> WKWebView { canvas.view }
  func updateNSView(_ view: WKWebView, context: Context) {}
}
