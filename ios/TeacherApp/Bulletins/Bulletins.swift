import FullVisionKit
import Foundation
import Observation
import TeacherKit
import WebKit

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
  private(set) var feed: Rules.PhoneBulletins?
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
  var notes: [Door.BulletinId: String] = [:]
  /// What Search looks for.
  var looked = ""
  var isLooking = false
  /// Words not yet posted, by class, and edits not yet saved, by bulletin.
  @ObservationIgnored var written: [Door.ClassId: BulletinDraft] = [:]
  @ObservationIgnored var edits: [Door.BulletinId: BulletinDraft] = [:]
  @ObservationIgnored unowned let teacher: Teacher
  @ObservationIgnored private(set) var pages: SharedPages!

  init(teacher: Teacher) {
    self.teacher = teacher
    pages = SharedPages(
      fetch: { [unowned teacher] url in
        guard let data = await teacher.picture(url.absoluteString) else { throw URLError(.fileDoesNotExist) }
        return data
      },
      ask: { [weak self] file in await self?.addresses(of: file) ?? [] })
  }

  var classId: Door.ClassId? { teacher.openClass }

  func read() async {
    // A read that fails leaves what was on screen.
    guard let classId, let read = try? await teacher.door.rules.readPhoneBulletins(classId) else { return }
    if feed != read { feed = read }
  }

  /// The class's bulletins are asked for again; the screen reads again when they changed.
  func refresh() async {
    guard let classId else { return }
    try? await teacher.door.refreshBulletins(classId)
    // It answers through a change; the pull shows that it was asked.
    try? await Task.sleep(for: .milliseconds(600))
  }

  /// Keeps them fresh until it is cancelled.
  func follow() async {
    guard let classId, let ticket = try? await teacher.door.followBulletins(classId) else { return }
    while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
    try? await teacher.door.leaveBulletins(ticket)
  }

  func release() { Task { try? await teacher.door.letGoOfPictures() } }

  func hideReminder(_ id: Door.BulletinId) async {
    guard let classId else { return }
    try? await teacher.door.rules.reminderTicked(classId, id: id)
  }

  /// Pin or Unpin from ⋯: the students' bar goes up or comes down at once. Pinned again, it shows on this phone too.
  func pin(_ item: Rules.PhoneBulletin, on: Bool) async {
    guard let classId else { return }
    notes[item.id] = nil
    let answer = try? await teacher.door.pinBulletin(classId, id: item.id, isPinned: on)
    if answer?.isDone == true {
      if on { try? await teacher.door.rules.reminderShown(classId, id: item.id) }
    } else {
      notes[item.id] = said(answer, or: on ? "It could not be pinned." : "It could not be unpinned.")
    }
  }

  func delete(_ item: Rules.PhoneBulletin) async {
    guard let classId else { return }
    notes[item.id] = nil
    let answer = try? await teacher.door.removeBulletin(classId, id: item.id)
    if answer?.isDone != true { notes[item.id] = said(answer, or: "It could not be deleted. Try again.") }
  }

  private func said(_ answer: Door.Answer?, or words: String) -> String {
    answer.map(\.why).flatMap { $0.isEmpty ? nil : $0 } ?? words
  }

  /// Where Take It Back stands now.
  func takeBackStands(_ key: String) async -> Door.TakeBackStands {
    guard let classId else { return .none }
    return (try? await teacher.door.readTakeBack(classId, key: key)) ?? .none
  }

  /// Takes a post back. One whose answer has not been read yet is asked for, then tried once more; if it cannot be, its
  /// bubble says to delete it.
  func takeBack(_ item: Rules.PhoneBulletin) async {
    guard let classId else { return }
    var done = (try? await teacher.door.takeBack(classId, key: item.key)) == true
    if !done {
      await refresh()
      done = (try? await teacher.door.takeBack(classId, key: item.key)) == true
    }
    if !done { notes[item.id] = "It could not be taken back. Open it and choose Delete This Bulletin." }
  }

  /// The addresses of a file's pages, in order.
  private func addresses(of file: String) async -> [URL] {
    guard let classId, let feed,
      let item = feed.bulletins.first(where: { $0.files.contains { $0.id.rawValue == file } }),
      let own = item.files.first(where: { $0.id.rawValue == file })
    else { return [] }
    var all: [URL] = []
    for page in 0..<Int(own.pages) {
      let address = try? await teacher.door.bulletinPicture(
        classId, bulletinId: item.id, fileId: own.id, page: Double(page))
      all.append((address ?? nil).flatMap(URL.init(string:)) ?? URL(string: "about:blank")!)
    }
    return all
  }
}

extension Teacher {
  /// The bytes at an address the data layer gave: its own files, the sample class's, or a small copy kept in Demo Mode.
  func picture(_ address: String) async -> Data? {
    guard let data = door.picture(address) else { return nil }
    return data.starts(with: Data("<svg".utf8)) ? await SampleSVG.picture(data) : data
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
