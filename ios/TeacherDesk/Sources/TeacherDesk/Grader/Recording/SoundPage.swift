import AppKit
import SwiftUI
import TeacherKit
import WebKit

/// The web's own player of a recording (shared/audio-player.ts), in a web view that shows nothing: every part it can play,
/// its speeds, Skip Silence and Voice Boost are the web's. The app hands it each part's bytes as it asks for them, and the
/// page loads nothing else.
@MainActor
final class SoundPage: NSObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
  /// Where it is, and what has just happened.
  struct Heard {
    let at: Double
    let isPlaying: Bool
    let hasEnded: Bool
    /// Why it can't be played.
    let failed: String?
  }

  let view: WKWebView
  private let script: String
  private var opening: CheckedContinuation<Bool, Never>?
  var hear: (Heard) -> Void = { _ in }
  /// A part's file.
  var file: (String) async -> Data? = { _ in nil }

  static func open(_ resources: Bundle) async -> SoundPage? {
    guard let page = resources.url(forResource: "sound-page", withExtension: "html"),
      let script = resources.url(forResource: "sound-page", withExtension: "js"),
      let text = try? String(contentsOf: script, encoding: .utf8)
    else { return nil }
    let sound = SoundPage(text)
    let isOpen = await withCheckedContinuation {
      sound.opening = $0
      sound.view.loadFileURL(page, allowingReadAccessTo: page)
    }
    guard isOpen else { return nil }
    // Its script answers nothing, which is no failure.
    do { try await sound.run(text) } catch { return nil }
    return sound
  }

  private init(_ script: String) {
    let settings = WKWebViewConfiguration()
    settings.mediaTypesRequiringUserActionForPlayback = []
    settings.websiteDataStore = .nonPersistent()
    (view, self.script) = (Silent(frame: .zero, configuration: settings), script)
    super.init()
    view.navigationDelegate = self
    settings.userContentController.addScriptMessageHandler(self, contentWorld: .defaultClient, name: "sound")
  }

  /// It holds this page for as long as it is there.
  func close() {
    tell("close()")
    hear = { _ in }
    file = { _ in nil }
    view.configuration.userContentController.removeAllScriptMessageHandlers()
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation) { answer(true) }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation, withError error: any Error) { answer(false) }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation, withError error: any Error
  ) { answer(false) }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { answer(false) }

  private func answer(_ isOpen: Bool) {
    opening?.resume(returning: isOpen)
    opening = nil
  }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    let said = message.body as? [String: Any] ?? [:]
    if let part = said["asks"] as? String { return (await file(part)?.base64EncodedString() ?? "", nil) }
    hear(
      Heard(
        at: said["at"] as? Double ?? 0, isPlaying: said["isPlaying"] as? Bool ?? false,
        hasEnded: said["hasEnded"] as? Bool ?? false, failed: said["failed"] as? String))
    return (nil, nil)
  }

  @discardableResult
  private func run(_ script: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
    try await view.callAsyncJavaScript(script, arguments: arguments, contentWorld: .defaultClient)
  }

  // MARK: What it is told

  /// `sound`: what the door says of it (`readSound`).
  func open(_ sound: String) { tell("open(JSON.parse(given))", ["given": sound]) }
  func play() { tell("play()") }
  func pause() { tell("pause()") }
  func seek(_ at: Double) { tell("seek(at)", ["at": at]) }
  func listen(_ ways: Rules.ListeningWays) {
    let ways: [String: Any] = ["speed": ways.speed, "skipsSilence": ways.skipsSilence, "hasBoost": ways.hasBoost]
    tell("listen(ways)", ["ways": ways])
  }
  /// Over and over between two times. Nil to stop.
  func loop(_ range: (from: Double, to: Double)?) {
    tell("loop(range)", ["range": range.map { ["from": $0.from, "to": $0.to] } ?? [:]])
  }
  /// A short listen, then back to where it was, playing or not.
  func preview(from: Double, to: Double) { tell("preview(range)", ["range": ["from": from, "to": to]]) }

  private func tell(_ what: String, _ arguments: [String: Any] = [:]) {
    // In the order asked: each is handed over before this returns.
    view.callAsyncJavaScript("sound.\(what)", arguments: arguments, in: nil, in: .defaultClient)
  }

  /// The keyboard and the pointer pass it by.
  private final class Silent: WKWebView {
    override var acceptsFirstResponder: Bool { false }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
  }
}

extension SoundPage {
  /// Puts a recording on, each part's file fetched as it is needed. False when it is gone, or no longer wanted once it is
  /// read: another's may be on by then, under that student's name.
  func open(
    _ cell: Door.Cell, isFirst: Bool, _ door: Door, isWanted: () -> Bool = { true }
  ) async -> Bool {
    guard let play = try? await door.readSound(cell, isFirst: isFirst), !play.isEmpty, isWanted() else { return false }
    file = { part in
      let part = Door.SoundPartId(rawValue: part)
      guard let address = (try? await door.openSound(cell, isFirst: isFirst, partId: part)) ?? nil else { return nil }
      let data = door.take(address)
      try? await door.letSoundGo(address)
      return data
    }
    open(play)
    return true
  }
}

/// It has to be in the window for its clock to run at every frame.
struct SoundInWindow: NSViewRepresentable {
  let sound: SoundPage
  func makeNSView(context: Context) -> WKWebView { sound.view }
  func updateNSView(_ view: WKWebView, context: Context) {}
}
