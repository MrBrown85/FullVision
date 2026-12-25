import AppKit
import Observation
import TeacherKit

/// How a student's work is shown while the Grader is open: its fit, zoom and turns, and Mark Up. What each press means and
/// keeps is the page rules' (features/grader/model/workLaid.ts and markSession.ts).
@MainActor @Observable
final class WorkLook {
  /// A note not saved yet.
  struct NewNote: Equatable {
    let id: Door.MarkId
    let classId: Door.ClassId
    let page: Door.PageId
    let at: Door.PagePoint
    /// Its box goes to the left of its pin, toward the page's middle.
    let isLeft: Bool
  }

  // MARK: What is on the screen

  private(set) var laid: Rules.WorkLaid?
  /// The pages' own shapes, once their pictures say: the hand-in may not.
  private(set) var shapes: [Door.PageId: Double] = [:]
  /// Each page's turn, in degrees. It goes when the Grader closes.
  private(set) var turns: [Door.PageId: Double] = [:]
  private(set) var pages: [Rules.ShownPage] = []
  private(set) var writings: [Rules.ShownWriting] = []
  private(set) var marks: Rules.MarksShown?

  // MARK: Mark Up

  /// The tools stay down, and the same one in hand, from one student with pages to the next.
  private(set) var isDown = false
  private(set) var tool = Rules.MarkTool.pen
  private(set) var ink = Door.Ink.red
  private(set) var note: NewNote? { didSet { if note != oldValue { scroll?.changesTool() } } }
  /// What its box holds. It is kept however the box goes, but by Cancel or Escape.
  @ObservationIgnored var noteText = ""
  /// Space is held, which makes any tool the Hand.
  var isSpace = false { didSet { if isSpace != oldValue { scroll?.changesTool() } } }
  /// Comment was pressed on the bar with nothing selected: the next press on a sentence pins to it.
  var isPicking = false { didSet { scroll?.changesTool() } }

  @ObservationIgnored weak var scroll: WorkScroll?
  /// The writings that take comments. Each answers whether it had words selected.
  @ObservationIgnored var selecting: [Door.HandInId: () -> Bool] = [:]
  @ObservationIgnored private(set) var cell: Door.Cell
  @ObservationIgnored private var opened: Rules.OpenedLook?
  @ObservationIgnored private var pane = CGSize.zero
  @ObservationIgnored private(set) var barHeight = 0.0
  @ObservationIgnored private(set) var covered = 0.0
  @ObservationIgnored private var stroke: Rules.Stroke?
  @ObservationIgnored private var laying = ReadOrder()
  @ObservationIgnored private var marking = ReadOrder()
  @ObservationIgnored private var asked: Rules.WorkToLay?
  private let rules: Rules
  private let door: Door

  init(_ door: Door, _ cell: Door.Cell) { (self.door, rules, self.cell) = (door, door.rules, cell) }

  var count: Int { pages.count + writings.count }
  /// The pointer moves the work, whatever it is on.
  var isHand: Bool { isSpace || (isDown && tool == .hand) }

  /// The work as it now is.
  func follow(_ shown: Rules.GraderShown) {
    let work = shown.work
    let isAnother = shown.workCell != cell || pages.map(\.id) != work?.pages.map(\.id) ?? []
    let kept = isAnother ? leaveNote() : nil
    (cell, pages, writings) = (shown.workCell, work?.pages ?? [], work?.writings ?? [])
    if isAnother { (stroke, isPicking) = (nil, false) }
    // With no pages to mark they go away, and the next student with some opens without them.
    if isDown, work?.markUp == nil { isDown = false }
    if isAnother { begin(after: kept) } else { Task { await readMarks() } }
    lay()
  }

  /// Another piece: Mark Up is away, and the fit kept is back.
  func beginPiece() {
    leaveNote()
    (isDown, opened, stroke) = (false, nil, nil)
  }

  // MARK: Fit and zoom

  func measure(pane: CGSize, barHeight: Double, covered: Double) {
    (self.pane, self.barHeight, self.covered) = (pane, barHeight, covered)
    lay()
  }

  func measure(barHeight: Double, covered: Double) { measure(pane: pane, barHeight: barHeight, covered: covered) }

  /// `glides`: a zoom, a fit or a turn, which is eased. A resized window fits again at once.
  private func lay(again isAgain: Bool = false, glides: Bool = false) {
    guard pane.width > 0 else { return }
    let asks = Rules.WorkToLay(
      pane: Rules.Room(width: pane.width, height: pane.height), barHeight: barHeight, covered: covered,
      pages: pages.map {
        Rules.LaidPage(page: $0.id, shape: shapes[$0.id] ?? $0.shape, turn: turns[$0.id] ?? 0)
      }, writings: Double(writings.count), opened: opened)
    guard isAgain || asks != asked else { return }
    asked = asks
    let read = laying.start()
    Task {
      guard let now = try? await rules.layWork(asks), laying.take(read) else { return }
      laid = now
      scroll?.arrange(glides: glides)
    }
  }

  private func change(_ choose: @escaping (Rules, Rules.OpenedLook?) async throws -> Rules.OpenedLook?) {
    Task {
      guard let now = try? await choose(rules, opened) else { return }
      opened = now
      lay(again: true, glides: true)
    }
  }

  /// − or +, about the pointer when it asked.
  func zoom(isIn: Bool, about point: NSPoint? = nil) {
    guard isIn ? laid?.canZoomIn == true : laid?.canZoomOut == true else { return }
    scroll?.hold(at: point, glides: true)
    change { try await $0.zoomStepped(isIn, opened: $1) }
  }

  /// A fit, or a percent.
  func choose(_ choice: String) {
    scroll?.hold(at: nil, glides: true)
    change { [count] in try await $0.zoomPicked(choice, count: Double(count), opened: $1) }
  }

  /// A page of Side by Side at Fit Width, with it at the top. The fit kept doesn't change.
  func open(_ page: Door.PageId) {
    openWide(zoom: 100)
    scroll?.opens = page
  }

  /// Fit Width, for now.
  func openWide(zoom: Double? = nil) {
    opened = Rules.OpenedLook(fit: .width, zoom: zoom ?? laid?.zoom ?? 100)
    lay(again: true, glides: true)
  }

  /// This page, or with none named, the one in the middle.
  func rotate(_ page: Door.PageId? = nil) {
    guard let page = page ?? scroll?.pageInView else { return }
    scroll?.hold(at: nil, glides: true)
    Task {
      turns[page] = (try? await rules.turnedOn(turns[page] ?? 0)) ?? 0
      lay(again: true, glides: true)
      await readMarks()
    }
  }

  func shaped(_ page: Rules.ShownPage, _ size: CGSize) {
    guard size.width > 0, size.height > 0 else { return }
    let shape = size.width / size.height
    guard abs(shape / (shapes[page.id] ?? page.shape) - 1) > 0.01 else { return }
    shapes[page.id] = shape
    lay()
  }

  // MARK: Mark Up

  /// They come down on a red Pen.
  func toggleTools() {
    let kept = leaveNote()
    (isDown, tool, ink) = (!isDown, .pen, .red)
    begin(after: kept)
  }

  func pick(_ tool: Rules.MarkTool) {
    leaveNote()
    self.tool = tool
    scroll?.changesTool()
  }
  func pick(_ ink: Door.Ink) { self.ink = ink }

  /// `kept`: the note left as the last marks go.
  private func begin(after kept: Task<Void, Never>?) {
    scroll?.changesTool()
    Task { [cell, isDown] in
      await kept?.value
      // Another device's newest come with it.
      try? await rules.marksBegun(cell, isDown: isDown)
      await readMarks()
    }
    Task { await readMarks() }
  }

  /// The marks on the pages, with the stroke being drawn.
  func readMarks() async {
    let read = marking.start()
    let turned = pages.map { Rules.TurnedPage(page: $0.id, turn: turns[$0.id] ?? 0) }
    let now = try? await rules.marksShown(cell.classId, pages: turned, stroke: stroke)
    guard let now, marking.take(read) else { return }
    if marks != now { marks = now }
    scroll?.drawMarks()
  }

  /// Does it, shows it, and shows what the server made of it.
  private func mark(
    _ finished: Rules.Stroke? = nil, _ save: @escaping (Rules, Door.ClassId) async throws -> Void
  ) {
    Task { [classId = cell.classId] in
      try? await save(rules, classId)
      // Another may have been begun meanwhile.
      if stroke == finished { stroke = nil }
      await readMarks()
      try? await rules.marksSaved()
      await readMarks()
    }
  }

  func step(isRedo: Bool) { mark { try await $0.marksStepped($1, isRedo: isRedo) } }
  func remove(_ id: Door.MarkId, on page: Door.PageId) { mark { try await $0.markRemoved($1, page: page, id: id) } }

  private static func newId() -> Door.MarkId { Door.MarkId(rawValue: UUID().uuidString.lowercased()) }

  /// The pointer is pressed on a page with a tool in hand.
  func press(on sheet: SheetView, at place: Door.PagePoint) {
    if tool == .note {
      leaveNote()
      Task { [page = sheet.page, classId = cell.classId] in
        let isLeft = try? await rules.isLeftward(place, turn: turns[page] ?? 0)
        guard isDown, tool == .note, pages.contains(where: { $0.id == page }) else { return }
        leaveNote()
        noteText = ""
        note = NewNote(id: Self.newId(), classId: classId, page: page, at: place, isLeft: isLeft ?? false)
      }
      return
    }
    if tool == .highlight { readInk(sheet) }
    stroke = Rules.Stroke(page: sheet.page, tool: tool, ink: ink, points: [place], tall: sheet.tall)
    Task { await readMarks() }
  }

  func draw(to place: Door.PagePoint) {
    guard stroke != nil, tool != .tick, tool != .cross else { return }
    stroke?.points.append(place)
    Task { await readMarks() }
  }

  /// Let go: it is saved. Nil when what was begun is dropped.
  func lift(isKept: Bool = true) {
    guard let done = stroke else { return }
    guard isKept else {
      stroke = nil
      Task { await readMarks() }
      return
    }
    mark(done) { try await $0.strokeDone($1, stroke: done, id: Self.newId()) }
  }

  /// Save Note. False when there were no words to keep.
  func saveNote() -> Bool {
    guard noteText.contains(where: { !$0.isWhitespace }) else { return false }
    leaveNote()
    return true
  }

  /// Its box goes, and what is typed in it is kept. Done once the marks have it: a Return then takes it along.
  @discardableResult
  func leaveNote() -> Task<Void, Never>? {
    guard let note else { return nil }
    self.note = nil
    guard noteText.contains(where: { !$0.isWhitespace }) else { return nil }
    let typed = Rules.NoteTyped(page: note.page, id: note.id, at: note.at, text: noteText)
    let kept = Task { [rules] in _ = try? await rules.noteKept(note.classId, typed: typed) }
    mark { _, _ in await kept.value }
    return kept
  }
  func dropNote() { note = nil }

  /// The writing on the page, for a highlight to settle on.
  private func readInk(_ sheet: SheetView) {
    guard !inked.contains(sheet.page), let ink = sheet.picture.flatMap(PageInk.init) else { return }
    inked.insert(sheet.page)
    Task { [page = sheet.page] in
      try? await door.readInk(page, grey: ink.grey, width: Double(ink.width), height: Double(ink.height))
    }
  }
  @ObservationIgnored private var inked: Set<Door.PageId> = []
}

/// A page's picture as greys, a letter for each pixel, small enough to read a line of writing in.
private struct PageInk {
  static let longest = 900.0
  let grey: String
  let (width, height): (Int, Int)

  init?(_ image: NSImage) {
    guard let picture = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
    let scale = min(1, Self.longest / Double(max(picture.width, picture.height)))
    (width, height) = (max(1, Int(Double(picture.width) * scale)), max(1, Int(Double(picture.height) * scale)))
    var pixels = [UInt8](repeating: 255, count: width * height)
    let size = CGRect(x: 0, y: 0, width: width, height: height)
    let isDrawn = pixels.withUnsafeMutableBytes { [width, height] bytes in
      guard
        let context = CGContext(
          data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width,
          space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
      else { return false }
      context.draw(picture, in: size)
      return true
    }
    guard isDrawn else { return nil }
    grey = String(String.UnicodeScalarView(pixels.map { Unicode.Scalar($0) }))
  }
}
