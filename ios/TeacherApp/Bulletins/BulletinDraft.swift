import Foundation
import FullVisionKit
import Observation
import TeacherKit

/// What the composer holds: a new bulletin, or the changes to a sent one. What may be posted, and what an edit sends, are
/// the door's to say.
@MainActor @Observable
final class BulletinDraft {
  struct NewFile: Identifiable {
    let id = UUID()
    let kind: String
    let title: String
    let pages: [WorkPage]
    /// The door's name for it, once it has been handed over.
    var held: Door.NewBulletinFile?
  }
  /// The sent bulletin being edited, as it was when Edit was pressed.
  struct Editing: Equatable {
    let id: Door.BulletinId
    let was: Rules.BulletinToEdit
  }
  static let wordsMost = 2000, pagesMost = 20

  var isReminder = false
  var words = ""
  var hasUntil = false
  var until = Date.now
  var piece: Door.AssessmentId?
  var linkOn = false
  var linkURL = ""
  var linkName = ""
  var reactions = false
  var files: [NewFile] = []
  /// A sent bulletin's own files taken off, until Save.
  var removed: [Door.BulletinFileId] = []
  var message = ""
  var busy = false
  /// Nil for a new one.
  let editing: Editing?

  init(editing: Editing? = nil) {
    self.editing = editing
    if let editing { fill(editing.was.words) }
  }

  /// Nothing in the box worth keeping.
  var isEmpty: Bool {
    words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      && !(linkOn && !linkURL.trimmingCharacters(in: .whitespaces).isEmpty) && files.isEmpty
  }

  /// A reminder's date is offered unless this edit is of one that has stopped being pinned.
  var asksUntil: Bool { isReminder && editing?.was.isUnpinned != true }

  /// A sent bulletin's own files that are still on it.
  var keptFiles: [Rules.PhoneFileOn] { editing?.was.files.filter { !removed.contains($0.id) } ?? [] }

  /// How many pages each file has, those already on it first.
  var pageCounts: [Double] { keptFiles.map(\.pages) + files.map { Double($0.pages.count) } }

  func fill(_ from: Door.BulletinWords) {
    (isReminder, words, reactions) = (from.kind == .reminder, from.text, from.reactionsOn)
    (linkOn, linkURL, linkName, piece) = (from.hasLink, from.link, from.linkName, from.workId)
    let day = Self.day.date(from: from.until)
    (hasUntil, until) = (day != nil, day ?? .now)
  }

  /// As the door takes it.
  var asWords: Door.BulletinWords {
    Door.BulletinWords(
      kind: isReminder ? .reminder : .announcement, text: words, hasLink: linkOn, link: linkURL, linkName: linkName,
      until: hasUntil ? Self.day.string(from: until) : "", workId: piece, reactionsOn: reactions)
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
      guard Int(pageCounts.reduce(0, +)) + pages.count <= Self.pagesMost else {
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

  /// Hands the new files to the door, each once.
  func handOver(to door: Door) async throws -> [Door.NewBulletinFile] {
    for at in files.indices where files[at].held == nil {
      let file = files[at]
      let pages = file.pages.map {
        Door.MadeBulletinPage(
          picture: door.hold($0.jpeg), pictureBytes: Double($0.jpeg.count), thumb: door.hold($0.thumb),
          thumbBytes: Double($0.thumb.count))
      }
      // It takes the ending off a file's name.
      let held = try await door.holdBulletinFile(
        file.title + (file.kind == "pdf" ? ".pdf" : ".jpg"), kind: file.kind == "pdf" ? .pdf : .photo, pages: pages)
      if files.indices.contains(at) { files[at].held = held }
    }
    return files.compactMap(\.held)
  }
}
