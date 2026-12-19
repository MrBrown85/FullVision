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

    @MainActor func item(_ color: WorkMark.Ink) -> PKToolPickerItem {
      switch self {
      case .pen, .highlight:
        let kind: WorkMark.Kind = self == .pen ? .pen : .highlight
        let item = PKToolPickerInkingItem(
          type: self == .pen ? .monoline : .marker, color: PageDrawing.color(color), width: PageDrawing.width(kind),
          azimuth: .pi / 2, identifier: rawValue)
        item.allowsColorSelection = false
        return item
      case .eraser: return PKToolPickerEraserItem(type: .vector)
      case .lasso: return PKToolPickerLassoItem()
      case .tick, .cross, .note:
        let symbol = self == .tick ? "checkmark" : self == .cross ? "xmark" : "note.text"
        var made = PKToolPickerCustomItem.Configuration(identifier: rawValue, name: rawValue.capitalized)
        made.imageProvider = { _ in Self.face(symbol, PageDrawing.color(color)) }
        return PKToolPickerCustomItem(configuration: made)
      }
    }

    /// A stamp's face in the tool picker.
    private static func face(_ symbol: String, _ color: UIColor) -> UIImage {
      let size = CGSize(width: 44, height: 96)
      return UIGraphicsImageRenderer(size: size).image { _ in
        UIColor.white.setFill()
        UIBezierPath(roundedRect: CGRect(x: 4, y: 8, width: 36, height: 96), cornerRadius: 8).fill()
        let look = UIImage.SymbolConfiguration(pointSize: 20, weight: .heavy)
        let mark = UIImage(systemName: symbol, withConfiguration: look)?.withTintColor(color)
        mark?.draw(at: CGPoint(x: 22 - (mark?.size.width ?? 0) / 2, y: 18))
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
  @ObservationIgnored var tool = Tool.pen
  @ObservationIgnored var color = WorkMark.Ink.red
  @ObservationIgnored weak var canvas: CanvasView?
  @ObservationIgnored private var rev = 0
  @ObservationIgnored private var touched = false

  init(page: GradePage, files: [CardWork.File], at: Int) { (self.page, self.files, self.at) = (page, files, at) }

  func open(_ teacher: Teacher) async {
    image = nil
    let file = files[at].id
    let picture = await teacher.workPicture(page, file, "page")
    let now: Page? = await teacher.grade("pageMarks", page.aid, page.sid, file, true)
    (marks, rev, sees) = (now?.marks ?? [], now?.rev ?? 0, now?.sees ?? "")
    signs = marks.filter { $0.type != .pen && $0.type != .highlight }
    (touched, canUndo, canRedo) = (false, false, false)
    image = picture
  }

  /// Saves the page if it was changed. False when the marks could not be kept: the page stays up and says why.
  func save(_ teacher: Teacher) async -> Bool {
    guard touched, let canvas, let image else { return true }
    let all = PageDrawing(picture: image.size).marks(canvas.drawing, was: marks) + signs
    guard let data = try? JSONEncoder().encode(all), let list = try? JSONSerialization.jsonObject(with: data) else {
      return false
    }
    message = await teacher.mark("savePageMarks", files[at].id, list, rev)
    touched = !message.isEmpty
    if message.contains("newest") { await open(teacher) }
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
  private func look() { (canUndo, canRedo) = (canvas?.undoManager?.canUndo ?? false, canvas?.undoManager?.canRedo ?? false) }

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
      set(signs.map { old in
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

struct MarkUpView: View {
  let work: MarkUp
  /// The page it closed on.
  let closed: (Int) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      ZStack {
        Color.page.ignoresSafeArea()
        if let image = work.image { PageCanvas(work: work, image: image).id(work.at).ignoresSafeArea(edges: .bottom) } else { ProgressView() }
      }
      .safeAreaInset(edge: .top, spacing: 0) { lines }
      .navigationTitle(work.files.count > 1 ? "Page \(work.at + 1) of \(work.files.count)" : "Mark Up")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { buttons }
    }
    .task { await work.open(teacher) }
    .sheet(item: Bindable(work).note) { note in NoteSheet(note: note) { work.write(note, $0) } }
  }

  private var lines: some View {
    VStack(spacing: 2) {
      if !work.message.isEmpty { Text(work.message).foregroundStyle(Color.missing).fontWeight(.semibold) }
      Text(work.sees).foregroundStyle(Color.ink2)
    }
    .font(.footnote)
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(8)
  }

  @ToolbarContentBuilder private var buttons: some ToolbarContent {
    ToolbarItemGroup(placement: .topBarLeading) {
      Button("Undo", systemImage: "arrow.uturn.backward") { work.undo() }.disabled(!work.canUndo)
      Button("Redo", systemImage: "arrow.uturn.forward") { work.redo() }.disabled(!work.canRedo)
    }
    ToolbarItemGroup(placement: .topBarTrailing) {
      if work.files.count > 1 {
        Button("Previous Page", systemImage: "chevron.left") { Task { await work.go(to: work.at - 1, teacher) } }
          .disabled(work.at == 0)
        Button("Next Page", systemImage: "chevron.right") { Task { await work.go(to: work.at + 1, teacher) } }
          .disabled(work.at == work.files.count - 1)
      }
      Button("Done") {
        Task {
          guard await work.save(teacher) else { return }
          closed(work.at)
          dismiss()
        }
      }
      .fontWeight(.semibold)
    }
  }
}

private struct NoteSheet: View {
  let note: MarkUp.Note
  let save: (String) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @FocusState private var typing: Bool

  var body: some View {
    NavigationStack {
      Form {
        TextField("Note", text: $text, axis: .vertical).lineLimit(4...10).focused($typing)
          .writingToolsBehavior(.disabled)
          .onChange(of: text) { if text.count > 500 { text = String(text.prefix(500)) } }
        if !note.isNew {
          Button("Delete Note", systemImage: "trash", role: .destructive) {
            save("")
            dismiss()
          }
        }
      }
      .navigationTitle(note.isNew ? "Add Note" : "Edit Note")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") {
            save(text)
            dismiss()
          }
          .accessibilityLabel(note.isNew ? "Add Note" : "Save Note")
        }
      }
    }
    .presentationDetents([.medium])
    .onAppear { (text, typing) = (note.text, true) }
  }
}
