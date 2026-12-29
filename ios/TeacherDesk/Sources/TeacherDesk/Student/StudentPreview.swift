import SwiftUI
import TeacherKit
import WebKit

/// Preview as Student: the student's own page, drawn on a phone or a Chromebook by the code their phone runs
/// (shared/preview-page.ts), in a web view given what the engine holds of the class (data-api/previewMemory.ts). It has no
/// network, saves nothing and sends nothing. What it opens as it goes, a picture or a quiz, it asks for here.
@MainActor @Observable
final class StudentPreview: NSObject, Identifiable {
  enum Phase { case opening, open, failed }
  /// Where it opens, when not at a piece of work or their page's own start. My Learning is as it would be with Show
  /// Overall Grade on.
  enum Tab: String { case bulletins, learning }

  private(set) var phase = Phase.opening
  /// ×, Escape or a press outside the phone has closed it.
  private(set) var isDone = false
  let name: String
  @ObservationIgnored let view: WKWebView
  @ObservationIgnored private let desk: Desk
  @ObservationIgnored private let classId: Door.ClassId
  @ObservationIgnored private let studentId: Door.StudentId
  /// The piece of work it opens at. Nil for their page's own start.
  @ObservationIgnored private let work: Door.AssessmentId?
  @ObservationIgnored private let tab: Tab?
  @ObservationIgnored private var loaded: CheckedContinuation<Bool, Never>?
  /// Opens a link the teacher has said yes to. The view's to give.
  @ObservationIgnored var follow: (URL) -> Void = { _ in }
  @ObservationIgnored var savePanel = SavePanel()
  @ObservationIgnored var printPanel = PrintPanel()

  private static let page = "preview-page"

  convenience init(_ desk: Desk, _ classId: Door.ClassId, _ student: Door.Student, work: Door.AssessmentId? = nil) {
    self.init(desk, classId, student.id, student.name, work: work)
  }

  init(
    _ desk: Desk, _ classId: Door.ClassId, _ studentId: Door.StudentId, _ name: String, work: Door.AssessmentId? = nil,
    tab: Tab? = nil
  ) {
    (self.desk, self.classId, self.studentId, self.name) = (desk, classId, studentId, name)
    (self.work, self.tab) = (work, tab)
    let set = WKWebViewConfiguration()
    // Nothing of it stays on this Mac.
    set.websiteDataStore = .nonPersistent()
    view = WKWebView(frame: .zero, configuration: set)
    super.init()
    set.userContentController.addScriptMessageHandler(Answers(self), contentWorld: .page, name: "preview")
    (view.navigationDelegate, view.uiDelegate) = (self, self)
  }

  func open() async {
    guard phase == .opening else { return }
    phase = await draw() ? .open : .failed
  }

  private func draw() async -> Bool {
    guard let page = desk.resources.url(forResource: Self.page, withExtension: "html"),
      let file = desk.resources.url(forResource: Self.page, withExtension: "js"),
      let script = try? String(contentsOf: file, encoding: .utf8), await load(page), let memory = await memory()
    else { return false }
    do {
      // The data layer reads these as it starts.
      _ = try await call("for (const key in copies) localStorage.setItem(key, copies[key])", ["copies": copies])
      _ = try await view.evaluateJavaScript(script + "\n;0")
      let isOpen = try await call(
        "return openPreviewHere(JSON.parse(memory), classId, studentId, work, tab)",
        [
          "memory": memory, "classId": classId.rawValue, "studentId": studentId.rawValue, "work": work?.rawValue ?? "",
          "tab": tab?.rawValue ?? "",
        ])
      return isOpen as? Bool == true
    } catch { return false }
  }

  /// The class has changed: it is drawn again.
  func refresh() async {
    guard phase == .open, let memory = await memory() else { return }
    _ = try? await call(
      "refreshPreviewHere(JSON.parse(memory), classId)", ["memory": memory, "classId": classId.rawValue])
  }

  private func memory() async -> String? { try? await desk.door.takePreviewOf(classId, studentId: studentId) }

  private func call(_ script: String, _ arguments: [String: Any]) async throws -> Any? {
    try await view.callAsyncJavaScript(script, arguments: arguments, contentWorld: .page)
  }

  /// What this Mac keeps of the class, and nothing of another's.
  private var copies: [String: String] {
    let others = desk.classes.map(\.id.rawValue).filter { $0 != classId.rawValue }
    return desk.store.all(startingWith: "gb-").filter { copy in !others.contains { copy.key.contains($0) } }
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

  /// What the page asks for, as text. A picture or a file goes as its bytes.
  fileprivate func answer(_ name: String, _ asked: String) async -> String? {
    guard name != "closed" else {
      isDone = true
      return nil
    }
    if name == "save" || name == "print" {
      await take(name, (try? JSONDecoder().decode([String].self, from: Data(asked.utf8))) ?? [])
      return nil
    }
    guard let text = try? await desk.door.answerPreview(classId, name: name, asked: asked) else { return nil }
    guard var answer = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
      let address = answer["url"] as? String
    else { return text }
    guard let data = desk.door.take(address) else { return nil }
    (answer["url"], answer["data"]) = (nil, data.base64EncodedString())
    answer["type"] = (answer["kind"] as? String).flatMap { Self.types[$0] } ?? "image/jpeg"
    return (try? JSONSerialization.data(withJSONObject: answer)).flatMap { String(bytes: $0, encoding: .utf8) }
  }

  /// A handout's Save, `[name, base64]`, and its Print. Its pages are all there is on the page while it prints
  /// (shared/handout-out.css).
  private func take(_ name: String, _ asked: [String]) async {
    if name == "save" {
      guard asked.count == 2, let file = Data(base64Encoded: asked[1]) else { return }
      _ = await savePanel.save(asked[0], file)
      return
    }
    guard let window = view.window else { return }
    let info = NSPrintInfo()
    let margin = 8 / 25.4 * 72.0
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (margin, margin, margin, margin)
    let job = view.printOperation(with: info)
    job.jobTitle = self.name
    // WebKit prints nothing from a view with no size.
    job.view?.frame = NSRect(origin: .zero, size: info.paperSize)
    _ = await printPanel.run(job, window)
  }

  /// A handout that is a file (shared/data-handout-files.ts, RESOURCE_FILE_KINDS). Every other thing is a picture.
  private static let types = ["html": "text/html", "txt": "text/plain", "epub": "application/epub+zip"]
}

/// The page holds what answers it, which must not hold the preview.
private final class Answers: NSObject, WKScriptMessageHandlerWithReply {
  weak var preview: StudentPreview?

  init(_ preview: StudentPreview) { self.preview = preview }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    guard let body = message.body as? [String: String], let name = body["name"], let asked = body["asked"] else {
      return (nil, nil)
    }
    return (await preview?.answer(name, asked), nil)
  }
}

extension StudentPreview: WKNavigationDelegate, WKUIDelegate {
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation) { answerLoad(true) }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation, withError error: any Error) { answerLoad(false) }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation, withError error: any Error
  ) { answerLoad(false) }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    answerLoad(false)
    phase = .failed
  }

  /// It goes nowhere but its own page and a handout's sealed frame.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    guard action.targetFrame?.isMainFrame == true else { return .allow }
    return action.request.url?.isFileURL == true ? .allow : .cancel
  }

  /// A link it has asked about opens in the teacher's browser.
  func webView(
    _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
    windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    if let url = action.request.url, ["http", "https"].contains(url.scheme) { follow(url) }
    return nil
  }
}

/// The preview, in a sheet over the page.
struct StudentPreviewSheet: View {
  let preview: StudentPreview
  let room: CGSize
  @Environment(Desk.self) private var desk
  @Environment(\.shutsBox) private var dismiss
  @Environment(\.openURL) private var openURL
  @Environment(\.savePanel) private var savePanel
  @Environment(\.printPanel) private var printPanel

  var body: some View {
    ZStack {
      WebShown(view: preview.view).opacity(preview.phase == .open ? 1 : 0)
      switch preview.phase {
      case .opening: ProgressView()
      case .failed:
        VStack(spacing: Look.space3) {
          NothingToShow(title: Shared.classFailed, hint: Shared.classFailedWhy)
          Button(Rules.StudentLabels.close) { dismiss() }.keyboardShortcut(.cancelAction)
        }
      case .open: EmptyView()
      }
    }
    .frame(width: min(1180, max(room.width - 48, 704)), height: max(room.height - 16, 560))
    .background(Look.surface)
    .task {
      preview.follow = { openURL($0) }
      (preview.savePanel, preview.printPanel) = (savePanel, printPanel)
      await preview.open()
    }
    .onChange(of: desk.version) { Task { await preview.refresh() } }
    .onChange(of: preview.isDone) { if preview.isDone { dismiss() } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Rules.StudentLabels.viewAsStudent)
  }
}

private struct WebShown: NSViewRepresentable {
  let view: WKWebView

  func makeNSView(context: Context) -> WKWebView {
    DispatchQueue.main.async { view.window?.makeFirstResponder(view) }
    return view
  }
  func updateNSView(_ view: WKWebView, context: Context) {}
}
