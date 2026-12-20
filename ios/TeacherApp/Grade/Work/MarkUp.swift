import Observation
import PencilKit
import SwiftUI

/// Mark Up, open on one student's pages (teacher-mobile/markup.ts). A page's marks are saved as a whole set, at Done and
/// when the page changes, on top of the version last read, so another device's marks are never written over.
@MainActor @Observable
final class MarkUp: Identifiable {
  enum Tool: String, CaseIterable {
    case pen, highlight, tick, cross, note, eraser, lasso

    /// PencilKit's own tool, or nil for one that stamps where the teacher taps.
    @MainActor func tool(_ color: WorkMark.Ink) -> PKTool? {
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

  private struct Page: Decodable, Sendable { let marks: [WorkMark], rev: Int, sees: String }
  struct Note: Identifiable, Equatable { let id: String, isNew: Bool, text: String, x: Double, y: Double }

  let page: GradePage
  let files: [CardWork.File]
  private(set) var at: Int
  private(set) var marks: [WorkMark] = []
  private(set) var signs: [WorkMark] = []
  private(set) var image: UIImage?
  private(set) var sees = ""
  private(set) var message = ""
  private(set) var canUndo = false
  private(set) var canRedo = false
  var note: Note?
  var tool = Tool.pen
  var color = WorkMark.Ink.red
  @ObservationIgnored weak var canvas: CanvasView?
  @ObservationIgnored private var rev = 0
  @ObservationIgnored private var touched = false

  init(page: GradePage, files: [CardWork.File], at: Int) { (self.page, self.files, self.at) = (page, files, at) }

  /// The page and its marks. When the marks can't be read the page stays blank, so nothing is drawn over them or saved.
  func open(_ teacher: Teacher) async {
    image = nil
    let file = files[at].id
    let picture = await teacher.workPicture(page, file, "page")
    guard let now: Page = try? await teacher.read("pageMarks", page.aid, page.sid, file, true) else { return }
    (marks, rev, sees) = (now.marks, now.rev, now.sees)
    signs = marks.filter { $0.type != .pen && $0.type != .highlight }
    (touched, canUndo, canRedo) = (false, false, false)
    image = picture
  }

  /// Saves the page if it was changed. False when the marks could not be kept: the page stays up and says why.
  func save(_ teacher: Teacher) async -> Bool {
    guard touched, let canvas, let image else { return true }
    let all = PageDrawing(picture: image.size).marks(canvas.drawing, was: marks) + signs
    guard all != marks else { return true }
    guard let data = try? JSONEncoder().encode(all), let list = try? JSONSerialization.jsonObject(with: data) else {
      return false
    }
    guard let said = await teacher.mark("savePageMarks", files[at].id, list, rev) else { return false }
    message = said
    if message.isEmpty {
      touched = false
      let now: Page? = await teacher.grade("pageMarks", page.aid, page.sid, files[at].id, false)
      rev = now?.rev ?? rev
    } else if message.contains("newest") {
      await open(teacher)
    }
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
    let id = UUID().uuidString.lowercased()
    guard tool != .note else {
      note = Note(id: id, isNew: true, text: "", x: place(x), y: place(y))
      return
    }
    set(signs + [WorkMark(id: id, type: tool == .tick ? .tick : .cross, color: color, x: place(x), y: place(y))])
  }

  /// A note opens its words; a tick or a cross comes off.
  func press(_ id: String) {
    guard let sign = signs.first(where: { $0.id == id }) else { return }
    if sign.type == .note {
      note = Note(id: id, isNew: false, text: sign.text ?? "", x: sign.x ?? 0, y: sign.y ?? 0)
    } else {
      set(signs.filter { $0.id != id })
    }
  }

  /// The note's words, as they are now: none takes it off.
  func write(_ note: Note, _ words: String) {
    let text = String(words.trimmingCharacters(in: .whitespacesAndNewlines).prefix(500))
    let mark = WorkMark(id: note.id, type: .note, color: color, x: note.x, y: note.y, text: text)
    if note.isNew {
      if !text.isEmpty { set(signs + [mark]) }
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

  /// The stamps changed, in the same undo list as the lines.
  private func set(_ new: [WorkMark]) {
    let was = signs
    canvas?.undoManager?.registerUndo(withTarget: self) { work in MainActor.assumeIsolated { work.set(was) } }
    signs = new
    drew()
  }
}
