import Foundation
import FullVisionKit
import Observation
import TeacherKit

/// What Write a Bulletin holds while its sheet is open: new, or the changes to a sent bulletin (teacher-mobile/
/// bulletins-write.ts).
@MainActor @Observable
final class BulletinDraft {
  struct NewFile: Identifiable {
    let id = UUID()
    let kind: String
    let title: String
    let pages: [WorkPage]
  }
  static let wordsMost = 2000, pagesMost = 20

  var isReminder = false
  var words = ""
  var hasUntil = false
  var until = Date.now
  var piece = ""
  var linkOn = false
  var linkURL = ""
  var linkName = ""
  var reactions = false
  var files: [NewFile] = []
  /// A sent bulletin's own files taken off, until Save.
  var removed: [String] = []
  var message = ""
  var busy = false
  /// The sent bulletin being edited; nil for a new one.
  let editing: BulletinItem?

  init(editing: BulletinItem? = nil) {
    self.editing = editing
    guard let b = editing else { return }
    (isReminder, words, reactions) = (b.isReminder, b.body, b.reactions)
    (linkOn, linkURL, linkName, piece) = (!b.linkURL.isEmpty, b.linkURL, b.linkTitle, b.assessmentID)
    // Stays Pinned Until is offered only while it is pinned, as on the desktop.
    if b.pinned, let day = Self.day.date(from: b.until) { (hasUntil, until) = (true, day) }
  }

  /// Nothing in the box worth keeping.
  var isEmpty: Bool {
    words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      && !(linkOn && !linkURL.trimmingCharacters(in: .whitespaces).isEmpty) && files.isEmpty
  }

  /// A reminder's date is offered unless this edit is of one that has stopped being pinned.
  var asksUntil: Bool { isReminder && !(editing.map { $0.isReminder && !$0.pinned } ?? false) }

  var pageCount: Int { files.reduce(0) { $0 + $1.pages.count } }

  /// A reminder's words, link and choices, filled from one that was not posted (BulletinScript.returned).
  func fill(_ back: ReturnedBulletin) {
    (isReminder, words, reactions) = (back.kind == "reminder", back.words, back.reactions)
    (linkOn, linkURL, linkName, piece) = (!back.linkURL.isEmpty, back.linkURL, back.linkTitle, back.assessmentID)
    let day = Self.day.date(from: back.until)
    (hasUntil, until) = (day != nil, day ?? .now)
  }

  static let day: DateFormatter = {
    let format = DateFormatter()
    format.dateFormat = "yyyy-MM-dd"
    format.locale = Locale(identifier: "en_US_POSIX")
    return format
  }()

  /// A photo or a PDF made into pages, added; or why it could not be.
  func add(_ data: Data, named name: String) {
    let title = name.replacing(/\.[A-Za-z0-9]{1,5}$/, with: "").replacing("_", with: " ")
      .trimmingCharacters(in: .whitespaces)
    do {
      let pages = try WorkPage.pages(ofFile: data)
      guard pageCount + pages.count <= Self.pagesMost else {
        message = "A bulletin can hold up to \(Self.pagesMost) pages in all."
        return
      }
      let isPDF = pages.first?.from == "pdf"
      files.append(
        NewFile(
          kind: isPDF ? "pdf" : "photo", title: String((title.isEmpty ? (isPDF ? "PDF" : "Photo") : title).prefix(200)),
          pages: pages))
      message = ""
    } catch {
      message =
        error == .tooManyPages
        ? "That PDF has more than \(Self.pagesMost) pages." : "That file couldn't be used. Choose a photo or a PDF."
    }
  }

  // MARK: As the data layer takes it

  /// The draft as data-bulletins takes it (tab-bulletins.ts, _asDraft).
  var script: String {
    let link = linkOn
    let fields: [String: Any] = [
      "kind": isReminder ? "reminder" : "announcement", "body": words, "link_url": link ? linkURL : "",
      "link_title": link ? linkName : "", "pinned": isReminder,
      "pinned_until": isReminder && hasUntil ? Self.day.string(from: until) : "",
      "assessment_id": isReminder ? piece : "", "reactions_on": reactions,
    ]
    return Self.json(fields)
  }

  /// The new files, with each page given to the data layer as a file of the app's.
  func filesScript(_ engine: Engine) -> String {
    let all = files.map { file in
      let pages = file.pages.map {
        "{ blob: \(engine.file($0.jpeg)), thumb: \(engine.file($0.thumb)), width: \($0.width), height: \($0.height) }"
      }
      return
        "{ kind: \(Self.json(file.kind)), title: \(Self.json(file.title)), pages: [\(pages.joined(separator: ", "))] }"
    }
    return "[\(all.joined(separator: ", "))]"
  }

  /// A sentence when the bulletin cannot be posted as it is, else ''.
  func problem(_ kept: [Int] = []) -> String {
    let pages = (kept + files.map(\.pages.count)).map { "{ pages: \($0) }" }.joined(separator: ", ")
    return "bulletinDraftProblem(Object.assign({}, \(script), { files: [\(pages)] }))"
  }

  /// What an edit sends: only what changed (shared/data-bulletin-files.ts, bulletinEditPatch).
  func patch(_ cid: String) -> String {
    let fields: [String: Any] = [
      "kind": isReminder ? "reminder" : "announcement", "body": words, "linkOn": linkOn, "linkUrl": linkURL,
      "linkTitle": linkName, "until": hasUntil ? Self.day.string(from: until) : "", "assessmentId": piece,
      "reactions": reactions,
    ]
    let id = Teacher.quote(editing?.id ?? "")
    // A bulletin deleted meanwhile gives nothing (undefined), where bulletinEditPatch would throw on it.
    return """
      (b => b ? bulletinEditPatch(\(Self.json(fields)), b) : undefined)(
        getBulletins(\(Teacher.quote(cid))).find(b => b.id === \(id)))
      """
  }

  static func json(_ value: Any) -> String {
    guard JSONSerialization.isValidJSONObject([value]),
      let data = try? JSONSerialization.data(withJSONObject: [value]),
      let text = String(data: data, encoding: .utf8)
    else { return "null" }
    return String(text.dropFirst().dropLast())
  }
}

/// A bulletin that was not posted, back for the teacher to put in the box or dismiss.
struct ReturnedBulletin: Decodable, Identifiable {
  let key: String
  let message: String
  let words: String
  let kind: String
  let until: String
  let assessmentID: String
  let linkURL: String
  let linkTitle: String
  let reactions: Bool
  var id: String { key }
}
