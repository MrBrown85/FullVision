import SwiftUI
import WebKit

/// A handout that is a web page, a text file or a book (Colin, Nov 17 2026; shared/handout-viewer.ts). A text file is
/// shown as text, never as a page. A web page runs in Apple's web view with storage of its own that ends when it
/// closes, and a link in it opens in Safari. A book is handed to Apple Books through the share sheet.
public struct HandoutDocumentView: View {
  let title: String
  let load: () async -> HandoutDocument?
  @Environment(\.dismiss) private var dismiss
  @State private var document: HandoutDocument?
  @State private var failed = false
  @State private var tries = 0

  /// `load`: the document, or nil when it did not come.
  public init(title: String, load: @escaping () async -> HandoutDocument?) { (self.title, self.load) = (title, load) }

  public var body: some View {
    NavigationStack {
      Group {
        if let document {
          switch document.kind {
          case .txt:
            ScrollView {
              Text(document.text).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding()
            }
          case .html:
            SealedPage(html: String(bytes: document.data, encoding: .utf8) ?? "").ignoresSafeArea(edges: .bottom)
          case .epub: Book(document: document)
          }
        } else if failed {
          ContentUnavailableView {
            Label("File Not Loaded", systemImage: "wifi.exclamationmark")
          } description: {
            Text("Check the internet connection and try again.")
          } actions: {
            Button("Try Again", systemImage: "arrow.clockwise") { tries += 1 }.buttonStyle(.borderedProminent)
          }
        } else {
          ProgressView("Loading Handout…")
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color.page)
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
      }
    }
    .presentationSizing(.page)
    .task(id: tries) {
      failed = false
      document = await load()
      failed = document == nil
    }
  }
}

/// A book: Apple Books reads it, so it goes there, as Save to Phone does on the web page.
private struct Book: View {
  let document: HandoutDocument

  var body: some View {
    ContentUnavailableView {
      Label(document.title, systemImage: "book.closed")
    } description: {
      Text("This handout is a book. Open it in Books to read it, or save it to your phone.")
    } actions: {
      ShareLink(item: document, preview: SharePreview(document.title)) {
        Label("Open in Books", systemImage: "book")
      }
      .buttonStyle(.borderedProminent)
    }
  }
}

/// A teacher's web page, as the web page's sealed frame has it: its scripts run, but it keeps nothing after it closes,
/// cannot go to another address, and a link opens in Safari.
private struct SealedPage: UIViewRepresentable {
  let html: String

  func makeCoordinator() -> Guard { Guard() }

  func makeUIView(context: Context) -> WKWebView {
    let setup = WKWebViewConfiguration()
    setup.websiteDataStore = .nonPersistent()
    setup.defaultWebpagePreferences.allowsContentJavaScript = true
    let view = WKWebView(frame: .zero, configuration: setup)
    view.navigationDelegate = context.coordinator
    view.uiDelegate = context.coordinator
    view.isOpaque = false
    view.loadHTMLString(html, baseURL: nil)
    return view
  }
  func updateUIView(_ view: WKWebView, context: Context) {}

  final class Guard: NSObject, WKNavigationDelegate, WKUIDelegate {
    func webView(
      _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
      decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
    ) {
      let url = action.request.url
      if url == nil || url?.absoluteString == "about:blank" || url?.scheme == "about" {
        decisionHandler(.allow)
        return
      }
      if action.targetFrame?.isMainFrame == false, action.navigationType == .other {
        decisionHandler(.allow)  // a frame inside the page, as the page itself has it
        return
      }
      decisionHandler(.cancel)
      Self.openOutside(url)
    }

    func webView(
      _ webView: WKWebView, createWebViewWith setup: WKWebViewConfiguration, for action: WKNavigationAction,
      windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
      Self.openOutside(action.request.url)
      return nil
    }

    /// Only a web address goes out, and only to Safari.
    private static func openOutside(_ url: URL?) {
      guard let url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { return }
      UIApplication.shared.open(url)
    }
  }
}
