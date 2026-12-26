import FullVisionKit
import Foundation
import Observation
import WebKit

/// One bulletin as the feed draws it (BulletinScript.feed).
struct BulletinItem: Decodable, Identifiable, Equatable {
  struct File: Decodable, Equatable {
    let id: String
    let isPhoto: Bool
    let title: String
    let pages: Int
    let ready: Bool
  }
  struct Seen: Decodable, Equatable {
    let waiting: Bool
    let text: String
    let main: String
    let rest: String
  }
  let id: String
  let key: String
  let waiting: Bool
  let isReminder: Bool
  let canTakeBack: Bool
  let pinned: Bool
  let until: String
  let untilText: String
  let assessmentID: String
  let linkURL: String
  let linkTitle: String
  let body: String
  let reactions: Bool
  let edited: Bool
  let at: String
  let day: String
  let seen: Seen
  let files: [File]

  /// What Copy copies, and Share hands the share sheet: the words, then the link with its name.
  var shareText: String {
    let link = linkURL.isEmpty ? "" : (linkTitle.isEmpty ? "" : linkTitle + ": ") + linkURL
    return [body.trimmingCharacters(in: .whitespacesAndNewlines), link].filter { !$0.isEmpty }.joined(separator: "\n")
  }

  /// What Search looks in.
  var searched: String { ([body, linkTitle, linkURL] + files.map(\.title)).joined(separator: "\n") }

  /// What a menu or a screen reader calls it: its first words, else its kind.
  var name: String {
    let words = body.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    if words.isEmpty { return isReminder ? "Reminder" : "Announcement" }
    return words.count > 60 ? words.prefix(59) + "…" : words
  }
}

struct BulletinFeed: Decodable, Equatable {
  struct Piece: Decodable, Equatable, Hashable {
    let id: String
    let title: String
  }
  let state: String
  let offered: Bool
  let pageOn: Bool
  /// The class's date, as YYYY-MM-DD.
  let today: String
  let items: [BulletinItem]
  struct Refusal: Decodable, Equatable {
    let id: String
    let bulletin: String
    let message: String
  }
  /// Delete refusals the outbox holds, until they are read.
  let refused: [Refusal]
  /// The reminder on the bar, or none: the web's own pick, with the ones ticked off on this phone left out.
  let reminderID: String
  let pieces: [Piece]

  var reminder: BulletinItem? { items.first { $0.id == reminderID } }
}

struct BulletinOutcome: Decodable {
  let ok: Bool
  let gone: Bool?
  let message: String
  /// A refused delete's place in the outbox, to be let go once its words are read.
  let refused: [String]?

  /// What a call that did not answer at all comes to: it did not go through.
  static let notSent = BulletinOutcome(ok: false, gone: false, message: "", refused: nil)
}

/// What is open round the composer's words. The box by the tabs (BoxByTabs) opens these too.
@MainActor @Observable
final class BulletinComposing {
  /// Something outside the words asks for the keyboard; the words let go of it once they have it.
  var calling = false
  /// The keyboard is on the words.
  var writing = false
  var camera = false
  var fromPhotos = false
  var fromFiles = false
  var linking = false
}

/// The Bulletins tab's state: what the data layer last said, and a refused save's words on its bubble.
@MainActor @Observable
final class Bulletins {
  private(set) var feed: BulletinFeed?
  /// What is open over the feed.
  var sheet: BulletinSheet?
  /// A sent bulletin in the composer for Edit; nil while it holds a new one.
  var editing: BulletinDraft?
  let composer = BulletinComposing()
  /// The composer's card is open: writing, or holding something. Otherwise Search is there.
  var isWriting: Bool {
    let draft = composing
    return composer.writing || composer.calling || composer.linking || !draft.isEmpty || draft.editing != nil
      || draft.isReminder
  }
  /// Moves on when the composer's box changes under it: a post leaves it empty, or a refused one comes back.
  var boxTurn = 0
  /// A refused edit, pin or delete says so under its bubble.
  var notes: [String: String] = [:]
  /// What Search looks for.
  var looked = ""
  var isLooking = false
  /// Words not yet posted, by class, and edits not yet saved, by bulletin.
  @ObservationIgnored var written: [String: BulletinDraft] = [:]
  @ObservationIgnored var edits: [String: BulletinDraft] = [:]
  @ObservationIgnored unowned let teacher: Teacher
  @ObservationIgnored private(set) var pages: SharedPages!

  init(teacher: Teacher) {
    self.teacher = teacher
    pages = SharedPages(
      fetch: { [unowned teacher] url in
        guard let data = await teacher.picture(url.absoluteString) else { throw URLError(.fileDoesNotExist) }
        return data
      },
      ask: { [unowned teacher] file in await teacher.addresses(ofBulletinFile: file) })
  }

  var cid: String { teacher.classID ?? "" }

  func read() async {
    guard !cid.isEmpty else { return }
    // A read that fails leaves what was on screen.
    guard let read = try? await teacher.engine.value(BulletinFeed.self, BulletinScript.feed(cid)) else { return }
    if feed != read { feed = read }
    for refusal in read.refused { notes[refusal.bulletin] = refusal.message }
    if !read.refused.isEmpty { _ = try? await teacher.engine.call(BulletinScript.dismiss(read.refused.map(\.id))) }
  }

  /// The class is read again from the server; the screen reads again when it changed.
  func refresh() async {
    guard !cid.isEmpty else { return }
    _ = try? await teacher.engine.call(BulletinScript.refresh(cid))
  }

  func release() { Task { _ = try? await teacher.engine.call(BulletinScript.release) } }

  /// A write to the data layer, then the screen reads what changed.
  func send(_ script: String) async -> BulletinOutcome {
    let out = (try? await teacher.engine.value(BulletinOutcome.self, script)) ?? .notSent
    teacher.changed()
    return out
  }

  func hideReminder(_ id: String) async {
    _ = try? await teacher.engine.call(BulletinScript.hide(id))
    teacher.changed()
  }

  /// Pin or Unpin from ⋯: the students' bar goes up or comes down at once. Pinned again, it shows on this phone too.
  func pin(_ item: BulletinItem, on: Bool) async {
    notes[item.id] = nil
    let out = await send(BulletinScript.pin(cid, item.id, on: on))
    // Pinned again, its bar shows on this phone again: only once the pin has gone through.
    if on, out.ok {
      _ = try? await teacher.engine.call(BulletinScript.unhide(item.id))
      teacher.changed()
    }
    if !out.ok, out.gone != true {
      notes[item.id] =
        out.message.isEmpty ? (on ? "It could not be pinned." : "It could not be unpinned.") : out.message
    }
  }

  func delete(_ item: BulletinItem) async {
    notes[item.id] = nil
    let out = await send(BulletinScript.delete(cid, item.id))
    if !out.ok, out.gone != true {
      notes[item.id] = out.message.isEmpty ? "It could not be deleted. Try again." : out.message
    }
    if let refused = out.refused, !refused.isEmpty {
      _ = try? await teacher.engine.call(BulletinScript.dismiss(refused))
    }
  }

  /// Where Take It Back stands now: waiting, sent or none.
  func takeBackState(_ key: String) async -> String {
    (try? await teacher.engine.value(String.self, BulletinScript.takeBackState(cid, key))) ?? "none"
  }

  /// Takes a post back. One the data layer does not know yet (its answer has not been read) is read for, then tried once
  /// more; if it cannot be, its card says to delete it.
  func takeBack(_ item: BulletinItem) async {
    var done = (try? await teacher.engine.value(Bool.self, BulletinScript.takeBack(cid, item.key))) == true
    if !done {
      await refresh()
      done = (try? await teacher.engine.value(Bool.self, BulletinScript.takeBack(cid, item.key))) == true
    }
    if !done { notes[item.id] = "It could not be taken back. Open it and choose Delete This Bulletin." }
    teacher.changed()
  }
}

extension Teacher {
  /// The bytes at an address the data layer gave: its own files, the sample class's, or a small copy kept in Demo Mode.
  func picture(_ address: String) async -> Data? {
    let data: Data?
    if address.hasPrefix("data:"), let comma = address.firstIndex(of: ",") {
      data = Data(base64Encoded: String(address[address.index(after: comma)...]))
    } else {
      data = engine.picture(address)
    }
    guard let data else { return nil }
    return data.starts(with: Data("<svg".utf8)) ? await SampleSVG.picture(data) : data
  }

  func addresses(ofBulletinFile file: String) async -> [URL] {
    let all = try? await engine.value([String].self, BulletinScript.pages(classID ?? "", file: file))
    return (all ?? []).compactMap { URL(string: $0) }
  }
}

/// Demo Mode's sample pictures are drawings (SVG), which a picture view cannot read: each is drawn once into a PNG.
@MainActor
enum SampleSVG {
  static func picture(_ svg: Data) async -> Data? {
    guard let text = String(bytes: svg, encoding: .utf8),
      let box = text.firstMatch(of: /viewBox="0 0 (\d+) (\d+)"/), let width = Double(box.1),
      let height = Double(box.2)
    else { return nil }
    let page = WKWebView(frame: CGRect(x: 0, y: 0, width: width, height: height))
    let html = "<html><meta name=\"viewport\" content=\"width=\(box.1)\"><body style=\"margin:0\">\(text)</body></html>"
    let loaded = Loaded()
    page.navigationDelegate = loaded
    page.loadHTMLString(html, baseURL: nil)
    await loaded.wait()
    let shot = try? await page.takeSnapshot(configuration: nil)
    return shot?.pngData()
  }

  private final class Loaded: NSObject, WKNavigationDelegate {
    private var done: CheckedContinuation<Void, Never>?
    private var finished = false

    func wait() async {
      if finished { return }
      await withCheckedContinuation { done = $0 }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      finished = true
      done?.resume()
      done = nil
    }
  }
}
