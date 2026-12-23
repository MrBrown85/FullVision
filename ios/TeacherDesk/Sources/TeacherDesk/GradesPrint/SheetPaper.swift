#if os(macOS)
import SwiftUI
import TeacherKit
import WebKit

/// The pages of a printed sheet: the web's own, in the Mac's web view, on the page the app's build made for them
/// (print-page.html, scripts/build-door-pack.mjs). The box shows one, made small. The printer gets them all.
@MainActor
final class SheetPaper: NSObject, WKNavigationDelegate {
  let view = PageView()
  private var opened: CheckedContinuation<Bool, Never>?

  /// Nil when the page can't be loaded: the box still opens, with no picture.
  static func open(_ resources: Bundle) async -> SheetPaper? {
    guard let page = resources.url(forResource: "print-page", withExtension: "html") else { return nil }
    let paper = SheetPaper()
    // Paper is white in dark mode too.
    paper.view.appearance = NSAppearance(named: .aqua)
    paper.view.navigationDelegate = paper
    let isOpen = await withCheckedContinuation {
      paper.opened = $0
      paper.view.loadFileURL(page, allowingReadAccessTo: page)
    }
    return isOpen ? paper : nil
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
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { answer(false) }

  /// Puts the pages in, with the one to show in the box.
  func put(_ box: Rules.PrintBox, showing page: Int, scale: CGFloat) async {
    let script = """
      document.body.innerHTML = pages.join('');
      document.body.children[page]?.setAttribute('data-shown', '');
      document.documentElement.style.cssText = `--scale: ${scale}; --margin: ${margin}in`;
      """
    _ = try? await view.callAsyncJavaScript(
      script,
      arguments: ["pages": box.pages.map(\.html), "page": page, "scale": scale, "margin": box.paper.margin],
      contentWorld: .defaultClient)
  }

  /// Prints every page on the paper it was made for, under the sheet's name.
  func print(_ box: Rules.PrintBox, in panel: PrintPanel) async -> Bool {
    guard let window = view.window else { return false }
    let info = NSPrintInfo()
    info.paperSize = NSSize(width: box.paper.width * 72, height: box.paper.height * 72)
    info.orientation = .portrait
    // In whole points. WebKit rounds a page's height down, and a sheet as tall as its page would run onto another.
    let margin = (box.paper.margin * 72).rounded(.down)
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (margin, margin, margin, margin)
    let job = view.printOperation(with: info)
    job.jobTitle = box.fileName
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
#endif
