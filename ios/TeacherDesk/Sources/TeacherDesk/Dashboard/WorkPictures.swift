import AppKit
import Observation
import TeacherKit

/// The pictures on the Inbox's sheets: small ones first, then whole. One that can't be had leaves its sheet white, and is
/// asked for again the next time the page is read.
@MainActor @Observable
final class WorkPictures {
  struct Sheet: Hashable {
    let assessment: Door.AssessmentId
    let student: Door.StudentId
    let page: Door.PageId
  }

  private enum Picture { case opening, failed, small(NSImage), whole(NSImage) }

  /// A whole page is about half a megabyte.
  private static let kept = 80

  private var pictures: [Sheet: Picture] = [:]
  /// The longest unseen first.
  @ObservationIgnored private var held: [Sheet] = []
  @ObservationIgnored private var onScreen: Set<Sheet> = []
  private let door: Door
  private let classId: Door.ClassId

  init(_ door: Door, _ classId: Door.ClassId) { (self.door, self.classId) = (door, classId) }

  func image(_ sheet: Sheet) -> NSImage? {
    switch pictures[sheet] {
    case .small(let image), .whole(let image): image
    case .opening, .failed, nil: nil
    }
  }

  func show(_ sheet: Sheet) {
    onScreen.insert(sheet)
    held.removeAll { $0 == sheet }
    held.append(sheet)
    if pictures[sheet] == nil { ask(sheet) }
  }

  func hide(_ sheet: Sheet) { onScreen.remove(sheet) }

  /// The page has been read again.
  func askAgain() {
    for sheet in onScreen { if case .failed = pictures[sheet] { ask(sheet) } }
  }

  private func ask(_ sheet: Sheet) {
    pictures[sheet] = .opening
    Task {
      let small = await fetch(sheet, .thumb)
      if let small { pictures[sheet] = .small(small) }
      if let whole = await fetch(sheet, .page) {
        pictures[sheet] = .whole(whole)
      } else if small == nil {
        pictures[sheet] = .failed
      }
      makeRoom()
    }
  }

  private func fetch(_ sheet: Sheet, _ size: Door.PictureSize) async -> NSImage? {
    let cell = Door.Cell(classId: classId, studentId: sheet.student, assessmentId: sheet.assessment)
    guard let address = try? await door.openPicture(cell, pageId: sheet.page, size: size) else { return nil }
    let data = door.take(address)
    try? await door.letGo(address)
    return data.flatMap { NSImage(data: $0) }
  }

  private func makeRoom() {
    for sheet in held where held.count > Self.kept && !onScreen.contains(sheet) {
      if case .opening = pictures[sheet] { continue }
      held.removeAll { $0 == sheet }
      pictures[sheet] = nil
    }
  }
}
