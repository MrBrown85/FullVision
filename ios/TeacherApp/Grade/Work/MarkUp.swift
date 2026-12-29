import Observation
import PencilKit
import SwiftUI
import TeacherKit

/// Mark Up, open on one student's pages (features/grader/model/phoneWork.ts). A page's marks are saved as a whole set, at Done and
/// when the page changes, on top of the version last read, so another device's marks are never written over.
@MainActor @Observable
final class MarkUp: Identifiable {
  enum Tool: String, CaseIterable {
    case pen, highlight, tick, cross, note, eraser, lasso

    /// PencilKit's own tool, or nil for one that stamps where the teacher taps.
    @MainActor func tool(_ color: Door.Ink) -> PKTool? {
      switch self {
      case .pen: PKInkingTool(ink: PageDrawing.ink(.pen, color), width: PageDrawing.width(.pen))
      case .highlight: PKInkingTool(ink: PageDrawing.ink(.highlight, color), width: PageDrawing.width(.highlight))
      case .eraser: PKEraserTool(.vector)
      case .lasso: PKLassoTool()
      case .tick, .cross, .note: nil
      }
    }

    var name: String {
      switch self {
      case .pen: "Pen"
      case .highlight: "Highlighter"
      case .tick: "Tick"
      case .cross: "Cross"
      case .note: "Note"
      case .eraser: "Eraser"
      case .lasso: "Move"
      }
    }
    var icon: String {
      switch self {
      case .pen: "pencil.tip"
      case .highlight: "highlighter"
      case .tick: "checkmark"
      case .cross: "xmark"
      case .note: "note.text"
      case .eraser: "eraser"
      case .lasso: "lasso"
      }
    }
  }

  struct Note: Identifiable, Equatable { let id: Door.MarkId, isNew: Bool, text: String, at: Door.PagePoint }

  let page: GradePage
  let files: [Rules.PhoneWorkPage]
  private(set) var at: Int
  private(set) var marks: [Rules.PhonePageMark] = []
  private(set) var signs: [Rules.PhonePageMark] = []
  private(set) var image: UIImage?
  private(set) var sees = ""
  private(set) var message = ""
  private(set) var canUndo = false
  private(set) var canRedo = false
  var note: Note?
  var tool = Tool.pen
  var color = Door.Ink.red
  @ObservationIgnored weak var canvas: CanvasView?
  @ObservationIgnored private var touched = false

  init(page: GradePage, files: [Rules.PhoneWorkPage], at: Int) {
    (self.page, self.files, self.at) = (page, files, at)
  }

  /// The page and its marks. When the marks can't be read the page stays blank, so nothing is drawn over them or saved.
  func open(_ teacher: Teacher) async {
    image = nil
    let file = files[at].id
    let picture = await teacher.picture(page, file, .page)
    guard let openClass = teacher.openClass else { return }
    let cell = Door.Cell(classId: openClass, studentId: page.student, assessmentId: page.assessment)
    guard let now = (try? await teacher.door.rules.phoneMarkingBegun(cell, page: file)) ?? nil else { return }
    (marks, sees) = (now.marks, now.sees)
    signs = marks.filter { !$0.isLine }
    (touched, canUndo, canRedo) = (false, false, false)
    image = picture
  }

  /// Saves the page if it was changed. False when the marks could not be kept: the page stays up and says why.
  func save(_ teacher: Teacher) async -> Bool {
    guard touched, let canvas, let image else { return true }
    let all = PageDrawing(picture: image.size).marks(canvas.drawing, was: marks) + signs
    guard all != marks else { return true }
    guard let kept = try? await teacher.door.rules.phoneMarksKept(files[at].id, marks: all) else { return false }
    message = kept.said
    if message.isEmpty { touched = false }
    if kept.isChanged { await open(teacher) }
    return message.isEmpty
  }

  func go(to page: Int, _ teacher: Teacher) async {
    guard files.indices.contains(page), await save(teacher) else { return }
    at = page
    await open(teacher)
  }

  // MARK: What the teacher does

  func drew() {
    touched = true
    look()
  }
  func undo() {
    canvas?.undoManager?.undo()
    drew()
  }
  func redo() {
    canvas?.undoManager?.redo()
    drew()
  }
  private func look() {
    (canUndo, canRedo) = (canvas?.undoManager?.canUndo ?? false, canvas?.undoManager?.canRedo ?? false)
  }

  func stamp(x: Double, y: Double) {
    let place = { (value: Double) in (value * 10000).rounded() / 10000 }
    let at = Door.PagePoint(x: place(x), y: place(y))
    guard tool != .note else {
      note = Note(id: .new(), isNew: true, text: "", at: at)
      return
    }
    set(signs + [sign(tool == .tick ? .tick : .cross, .new(), at)])
  }

  /// A note opens its words; a tick or a cross comes off.
  func press(_ id: Door.MarkId) {
    guard let sign = signs.first(where: { $0.id == id }) else { return }
    if sign.kind == .note, let at = sign.at {
      note = Note(id: id, isNew: false, text: sign.text, at: at)
    } else {
      set(signs.filter { $0.id != id })
    }
  }

  /// The note's words, as they are now: none takes it off.
  func write(_ note: Note, _ words: String) {
    let text = String(words.trimmingCharacters(in: .whitespacesAndNewlines).prefix(500))
    if note.isNew {
      if !text.isEmpty { set(signs + [sign(.note, note.id, note.at, text)]) }
    } else if text.isEmpty {
      set(signs.filter { $0.id != note.id })
    } else {
      set(
        signs.map { old in
          var new = old
          if old.id == note.id { new.text = text }
          return new
        })
    }
  }

  private func sign(
    _ kind: Rules.PhoneMarkKind, _ id: Door.MarkId, _ at: Door.PagePoint, _ text: String = ""
  ) -> Rules.PhonePageMark {
    Rules.PhonePageMark(id: id, kind: kind, ink: kind == .note ? .red : color, width: 0, points: [at], text: text)
  }

  /// The stamps changed, in the same undo list as the lines.
  private func set(_ new: [Rules.PhonePageMark]) {
    let was = signs
    canvas?.undoManager?.registerUndo(withTarget: self) { work in MainActor.assumeIsolated { work.set(was) } }
    signs = new
    drew()
  }
}

extension Door.MarkId {
  /// A mark made here: its own from the start.
  static func new() -> Self { Self(rawValue: UUID().uuidString.lowercased()) }
}
