import SwiftUI
import TeacherKit
import WebKit

/// The pages of a printed sheet: the web's own, in the Mac's web view, on the page the app's build made for them
/// (print-page.html and report-page.html, scripts/build-door-pack.mjs). Print Grades' box shows one, made small. The
/// printer gets them all.
@MainActor
final class SheetPaper: NSObject, WKNavigationDelegate {
  let view = PageView()
  private let page: URL
  private var opened: CheckedContinuation<Bool, Never>?
  /// The page is not there: the Mac ended the process WebKit draws it in, as it does when it is short of room.
  private var isLost = false
  /// One load at a time: two fills that both find it lost wait for the same one.
  private var loading: Task<Bool, Never>?

  private init(_ page: URL) { self.page = page }

  /// Nil when the page can't be loaded: the box still opens, with no picture.
  static func open(_ resources: Bundle, page name: String = "print-page") async -> SheetPaper? {
    guard let page = resources.url(forResource: name, withExtension: "html") else { return nil }
    let paper = SheetPaper(page)
    // Paper is white in dark mode too.
    paper.view.appearance = NSAppearance(named: .aqua)
    paper.view.navigationDelegate = paper
    return await paper.load() ? paper : nil
  }

  private func load() async -> Bool {
    if let loading { return await loading.value }
    let one = Task {
      isLost = false
      return await withCheckedContinuation {
        opened = $0
        _ = view.loadFileURL(page, allowingReadAccessTo: page)
      }
    }
    loading = one
    defer { loading = nil }
    return await one.value
  }

  private func answer(_ isOpen: Bool) {
    opened?.resume(returning: isOpen)
    opened = nil
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation) { answer(true) }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation, withError error: any Error) { answer(false) }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation, withError error: any Error
  ) { answer(false) }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    isLost = true
    answer(false)
  }

  /// Puts the pages in, with the one to show in the box.
  func put(_ box: Rules.PrintBox, showing page: Int, scale: CGFloat) async {
    let script = """
      document.body.innerHTML = pages.join('');
      document.body.children[page]?.setAttribute('data-shown', '');
      document.documentElement.style.cssText = `--scale: ${scale}; --margin: ${margin}in`;
      """
    func putIn() async -> Bool {
      do {
        _ = try await view.callAsyncJavaScript(
          script,
          arguments: ["pages": box.pages.map(\.html), "page": page, "scale": scale, "margin": box.paper.margin],
          contentWorld: .defaultClient)
        return true
      } catch { return false }
    }
    if !isLost, await putIn() { return }
    let isBack = await load()
    let isIn = isBack ? await putIn() : false
    isLost = !isIn
  }

  /// Prints every page on the paper it was made for, under the sheet's name.
  func print(_ box: Rules.PrintBox, in panel: PrintPanel) async -> Bool {
    guard let window = view.window else { return false }
    let size = NSSize(width: box.paper.width * 72, height: box.paper.height * 72)
    return await print(on: size, margin: box.paper.margin * 72, named: box.fileName, in: panel, over: window)
  }

  /// In points. The view has to be in a window, though not the one the print window opens over.
  func print(on size: NSSize, margin: Double, named name: String, in panel: PrintPanel, over window: NSWindow) async
    -> Bool
  {
    // A job on a page that isn't there never ends.
    guard !isLost else { return false }
    let info = NSPrintInfo()
    info.paperSize = size
    info.orientation = .portrait
    // In whole points. WebKit rounds a page's height down, and a sheet as tall as its page would run onto another.
    let margin = margin.rounded(.down)
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (margin, margin, margin, margin)
    let job = view.printOperation(with: info)
    job.jobTitle = name
    // WebKit prints nothing from a view with no size.
    job.view?.frame = NSRect(origin: .zero, size: info.paperSize)
    return await panel.run(job, window)
  }
}

/// A picture: the keyboard and the pointer pass it by.
final class PageView: WKWebView {
  override var acceptsFirstResponder: Bool { false }
  override func hitTest(_ point: NSPoint) -> NSView? { nil }
}

struct PaperShown: NSViewRepresentable {
  let paper: SheetPaper
  func makeNSView(context: Context) -> PageView { paper.view }
  func updateNSView(_ view: PageView, context: Context) {}
}
