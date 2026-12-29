import Foundation
import FullVisionKit
import TeacherKit

/// A bulletin half written is still in the box when the app is closed and opened again, as in Messages. It is kept with
/// everything else on this phone, so signing out takes it too.
extension BulletinDraft {
  struct Kept: Codable, Equatable {
    var isReminder = false, words = "", hasUntil = false, until = Date.distantPast
    var piece = "", linkOn = false, linkURL = "", linkName = "", reactions = false
  }

  /// Nothing for an edit, which is of a bulletin already sent, or for an empty box.
  var kept: Kept? {
    guard editing == nil, !isEmpty || isReminder else { return nil }
    return Kept(
      isReminder: isReminder, words: words, hasUntil: hasUntil, until: hasUntil ? until : .distantPast,
      piece: piece?.rawValue ?? "",
      linkOn: linkOn, linkURL: linkURL, linkName: linkName, reactions: reactions)
  }

  convenience init(_ kept: Kept?, files: [KeptFile]) {
    self.init()
    if let kept {
      (isReminder, words, reactions) = (kept.isReminder, kept.words, kept.reactions)
      (linkOn, linkURL, linkName) = (kept.linkOn, kept.linkURL, kept.linkName)
      piece = kept.piece.isEmpty ? nil : Door.AssessmentId(rawValue: kept.piece)
      if kept.hasUntil { (hasUntil, until) = (true, kept.until) }
    }
    self.files = files.map { file in NewFile(kind: file.kind, title: file.title, pages: file.pages.map(\.page)) }
  }

  struct KeptFile: Codable {
    struct Page: Codable {
      let jpeg: Data, thumb: Data
      let width: Int, height: Int
      let from: String
      var page: WorkPage { WorkPage(jpeg: jpeg, thumb: thumb, width: width, height: height, from: from) }
    }
    let kind: String, title: String
    let pages: [Page]

    init(_ file: NewFile) {
      (kind, title) = (file.kind, file.title)
      pages = file.pages.map {
        Page(jpeg: $0.jpeg, thumb: $0.thumb, width: $0.width, height: $0.height, from: $0.from)
      }
    }
  }
}

extension Bulletins {
  private func key(_ classId: Door.ClassId) -> String { "fv-phone-bulletin-draft-" + classId.rawValue }
  private func filesKey(_ classId: Door.ClassId) -> String { "fv-phone-bulletin-files-" + classId.rawValue }

  /// The box as it was left when the app closed.
  func kept(_ classId: Door.ClassId) -> BulletinDraft {
    BulletinDraft(teacher.kept(key(classId)), files: teacher.kept(filesKey(classId)) ?? [])
  }

  /// Once typing rests. An emptied box is let go of at once.
  func keep(_ draft: BulletinDraft) async {
    guard let classId, draft.editing == nil, written[classId] === draft else { return }
    let kept = draft.kept
    if kept != nil {
      try? await Task.sleep(for: .milliseconds(400))
      if Task.isCancelled { return }
    }
    teacher.keep(kept, as: key(classId))
  }

  func keepFiles(_ draft: BulletinDraft) {
    guard let classId, draft.editing == nil, written[classId] === draft else { return }
    teacher.keep(draft.files.isEmpty ? nil : draft.files.map(BulletinDraft.KeptFile.init), as: filesKey(classId))
  }

  /// Posted, so a box opened again does not hold it.
  func letGo(_ classId: Door.ClassId) {
    teacher.keep(BulletinDraft.Kept?.none, as: key(classId))
    teacher.keep([BulletinDraft.KeptFile]?.none, as: filesKey(classId))
  }
}

extension Teacher {
  func kept<T: Decodable>(_ key: String) -> T? {
    store.get(key).flatMap { try? JSONDecoder().decode(T.self, from: Data($0.utf8)) }
  }

  func keep<T: Encodable>(_ value: T?, as key: String) {
    if let value, let data = try? JSONEncoder().encode(value) {
      store.set(key, String(bytes: data, encoding: .utf8) ?? "")
    } else {
      store.remove(key)
    }
  }
}
