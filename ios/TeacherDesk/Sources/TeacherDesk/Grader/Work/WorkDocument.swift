import AppKit
import SwiftUI
import TeacherKit

/// Everything on the work's side, one under another: whose work it is, the writings, the pages, then what else came in.
/// The pages are laid out here from the sizes the rules give, and the rest is SwiftUI's.
final class WorkDocument: NSView {
  let work: StudentWork
  var look: WorkLook { work.look }
  weak var pane: WorkScroll?
  private(set) var pages: [SheetView] = []
  private(set) var now = Plan()
  /// Under the tool bar, and round the first of the pages.
  private(set) var top: CGFloat = 0
  private var writings: [Door.HandInId: MeasuredHost] = [:]
  private lazy var whose = MeasuredHost { [weak self] in self?.relay() }
  private lazy var under = MeasuredHost { [weak self] in self?.relay() }
  private var tiles: [Door.PageId: MeasuredHost] = [:]
  private var failures: [Door.PageId: MeasuredHost] = [:]
  private var notes: [Door.MarkId: MeasuredHost] = [:]
  private var newNote: (note: WorkLook.NewNote, host: MeasuredHost)?
  private var isNewNoteSeen = false
  private lazy var pointer = WorkPointer(self)

  init(_ work: StudentWork) {
    self.work = work
    super.init(frame: .zero)
    addSubview(whose)
    addSubview(under)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override var isFlipped: Bool { true }
  override var acceptsFirstResponder: Bool { true }

  // MARK: What is on it

  /// `shown`: the page as it is now. `grader`: for what the parts under and over the pages do.
  func show(_ shown: Rules.GraderShown, _ grader: Grader, isAnother: Bool) {
    if isAnother { clear() }
    let side = shown.work
    let had = Dictionary(uniqueKeysWithValues: pages.map { ($0.page, $0) })
    pages = (side?.pages ?? []).map { page in
      if let sheet = had[page.id] { return sheet }
      let sheet = SheetView(page: page)
      addSubview(sheet, positioned: .below, relativeTo: whose)
      return sheet
    }
    for (id, sheet) in had where !pages.contains(where: { $0.page == id }) { sheet.removeFromSuperview() }
    for one in side?.writings ?? [] {
      let host = writings[one.id] ?? added { [weak self] in self?.relay() }
      writings[one.id] = host
      host.show(WritingRow(cell: shown.workCell, writing: one, takesPins: side?.takesPins == true, grader: grader))
    }
    for (id, host) in writings where !(side?.writings.contains { $0.id == id } ?? false) {
      host.removeFromSuperview()
      writings[id] = nil
    }
    whose.show(WhoseWork(shown: shown, grader: grader))
    under.show(UnderWork(shown: shown, grader: grader))
    showPictures(shown)
    drawMarks()
    relay()
  }

  private func clear() {
    for host in writings.values { host.removeFromSuperview() }
    for host in notes.values { host.removeFromSuperview() }
    for host in [tiles, failures].flatMap(\.values) { host.removeFromSuperview() }
    (writings, notes, tiles, failures) = ([:], [:], [:], [:])
    dropNewNote()
    for sheet in pages { sheet.removeFromSuperview() }
    (pages, now) = ([], Plan())
  }

  private func added(_ changed: @escaping () -> Void) -> MeasuredHost {
    let host = MeasuredHost(changed)
    addSubview(host)
    return host
  }

  /// The small picture until the whole one is here, and a grey sheet until either is.
  private func showPictures(_ shown: Rules.GraderShown) {
    for (sheet, page) in zip(pages, shown.work?.pages ?? []) {
      let of = { (size: Door.PictureSize) in StudentWork.Page(cell: shown.workCell, id: page.id, size: size) }
      let (whole, small) = (work.picture(of(.page)), work.picture(of(.thumb)))
      if case .here(let image) = whole {
        sheet.show(image)
        look.shaped(page, image.pixels)
      } else if case .here(let image) = small {
        sheet.show(image)
      }
      if case .failed = whole {
        let host = failures[page.id] ?? added { [weak self] in self?.place() }
        failures[page.id] = host
        host.show(WorkSaid(words: Rules.GraderLabels.pageFailed) { [work] in work.ask(of(.page)) }.frame(width: 320))
      } else {
        failures.removeValue(forKey: page.id)?.removeFromSuperview()
      }
    }
  }

  // MARK: Layout

  /// Something in it is as tall as something else now.
  private func relay() { pane?.arrange(glides: false) }

  func sheet(_ page: Door.PageId) -> SheetView? { pages.first { $0.page == page } }

  func plan(_ laid: Rules.WorkLaid) -> Plan {
    guard let pane else { return now }
    let (seen, edge, gap) = (pane.frame.size, laid.edge, laid.gap)
    // In the middle of what shows of the pane.
    let middle = laid.spare.width + (seen.width - laid.covered) / 2
    var plan = Plan()
    var widest: CGFloat = 0
    top = look.barHeight + edge
    var y = laid.spare.height + top
    func put(_ view: NSView, _ size: CGSize, x: CGFloat? = nil, gap: CGFloat) {
      plan.frames[ObjectIdentifier(view)] = NSRect(
        x: (x ?? middle - size.width / 2).rounded(), y: y, width: size.width, height: size.height)
      y += size.height > 0 ? size.height + gap : 0
    }
    put(whose, CGSize(width: seen.width - laid.covered, height: whose.tall), gap: gap)
    var parts: [(view: NSView, size: CGSize)] = look.writings.compactMap { one in
      guard let host = writings[one.id] else { return nil }
      return (host, CGSize(width: host.wide, height: host.tall))
    }
    for (sheet, size) in zip(pages, laid.pages) {
      parts.append((sheet, CGSize(width: size.sheet.width, height: size.sheet.height)))
      let page = CGSize(width: size.page.width, height: size.page.height)
      plan.papers[ObjectIdentifier(sheet)] = (page, look.turns[sheet.page] ?? 0)
    }
    if laid.across > 1 {
      for row in stride(from: 0, to: parts.count, by: Int(laid.across)) {
        let here = parts[row..<min(row + Int(laid.across), parts.count)]
        let width = here.reduce(0) { $0 + $1.size.width } + gap * CGFloat(here.count - 1)
        var x = middle - width / 2
        let start = y
        for part in here {
          y = start
          put(part.view, part.size, x: x, gap: 0)
          x += part.size.width + gap
        }
        widest = max(widest, width)
        y = start + (here.map(\.size.height).max() ?? 0) + gap
      }
    } else {
      for part in parts {
        put(part.view, part.size, gap: gap)
        widest = max(widest, part.size.width)
      }
    }
    put(under, CGSize(width: min(640, seen.width - laid.covered - 2 * edge), height: under.tall), gap: gap)
    // At the right there is at least what the rubric is over, to pull the page out from under it.
    let spare = laid.spare.width + max(laid.spare.width, look.covered - laid.covered)
    // A page wider than the pane keeps its left in reach.
    let wide = max(seen.width, widest + 2 * edge + laid.covered) + spare
    let over = max(0, (widest + 2 * edge + laid.covered - seen.width) / 2)
    if over > 0 { plan.frames = plan.frames.mapValues { $0.offsetBy(dx: over, dy: 0) } }
    plan.size = NSSize(width: wide, height: max(seen.height, y - gap + edge + laid.spare.height))
    return plan
  }

  func apply(_ plan: Plan) {
    now = plan
    setFrameSize(plan.size)
    for sheet in pages {
      let id = ObjectIdentifier(sheet)
      guard let frame = plan.frames[id], let paper = plan.papers[id] else { continue }
      sheet.lay(in: frame, page: paper.size, turn: paper.turn)
    }
    for host in [whose, under] + writings.values {
      if let frame = plan.frames[ObjectIdentifier(host)], host.frame != frame { host.frame = frame }
    }
    place()
  }

  /// What lies over the pages goes where they are.
  private func place() {
    for (id, host) in failures {
      guard let frame = sheet(id)?.frame else { continue }
      host.frame = NSRect(
        x: frame.midX - host.wide / 2, y: frame.midY - host.tall / 2, width: host.wide, height: host.tall)
    }
    for (id, host) in tiles {
      guard let frame = sheet(id)?.frame else { continue }
      host.frame = NSRect(x: frame.maxX - host.wide - 6, y: frame.minY + 6, width: host.wide, height: host.tall)
    }
    for page in look.marks?.pages ?? [] {
      for note in page.notes { notes[note.id].map { place($0, page.page, note.at, isLeft: note.isLeft) } }
    }
    guard let (note, host) = newNote else { return }
    place(host, note.page, note.at, isLeft: note.isLeft)
    // Placed low on the page, it comes up until its buttons are seen.
    if !isNewNoteSeen, host.tall > 0 {
      isNewNoteSeen = true
      host.scrollToVisible(host.bounds.insetBy(dx: 0, dy: -Look.space3))
    }
  }

  /// A note's box is under its pin, and toward the page's middle.
  private func place(_ host: MeasuredHost, _ page: Door.PageId, _ at: Door.PagePoint, isLeft: Bool) {
    guard let sheet = sheet(page) else { return }
    let pin = convert(sheet.point(of: at), from: sheet)
    let x = isLeft ? pin.x - host.wide + NoteBox.pin : pin.x - NoteBox.pin
    host.frame = NSRect(x: x, y: pin.y - 12, width: host.wide, height: host.tall)
  }

  // MARK: Marks

  func drawMarks() {
    let shown = look.marks?.pages ?? []
    for page in shown { sheet(page.page)?.draw(page.marks) }
    var here: Set<Door.MarkId> = []
    for page in shown where sheet(page.page) != nil {
      for note in page.notes {
        here.insert(note.id)
        let host = notes[note.id] ?? added { [weak self] in self?.place() }
        notes[note.id] = host
        host.show(NoteBox(note: note, page: page.page, look: look))
      }
    }
    for (id, host) in notes where !here.contains(id) {
      host.removeFromSuperview()
      notes[id] = nil
    }
    showTools()
    place()
  }

  /// The box of a note being written, and in Side by Side each page's own Rotate.
  func showTools() {
    let isTiled = look.laid?.fit == .all
    for sheet in pages {
      sheet.opens = isTiled && !look.isDown ? { [look] in look.open(sheet.page) } : nil
      if isTiled, tiles[sheet.page] == nil {
        let host = added { [weak self] in self?.place() }
        host.show(TurnButton { [look] in look.rotate(sheet.page) })
        tiles[sheet.page] = host
      } else if !isTiled {
        tiles.removeValue(forKey: sheet.page)?.removeFromSuperview()
      }
    }
    guard newNote?.note != look.note else { return }
    dropNewNote()
    guard let note = look.note else { return }
    let host = added { [weak self] in self?.place() }
    host.show(NewNoteBox(look: look, isLeft: note.isLeft) { [weak self] in self?.takeKeyboard() })
    (newNote, isNewNoteSeen) = ((note, host), false)
    place()
  }

  private func dropNewNote() {
    newNote?.host.removeFromSuperview()
    newNote = nil
  }

  /// The keyboard stays with the work once a box in it is done with.
  func takeKeyboard() { window?.makeFirstResponder(self) }

  // MARK: The pointer

  /// With the Hand, a press anywhere moves the work.
  override func hitTest(_ point: NSPoint) -> NSView? {
    let hit = super.hitTest(point)
    return look.isHand && hit != nil && pane?.isWriting != true ? self : hit
  }
  override func mouseDown(with event: NSEvent) { pointer.down(event) }
  override func mouseDragged(with event: NSEvent) { pointer.move(event) }
  override func mouseUp(with event: NSEvent) { pointer.up() }
  override func resetCursorRects() {
    addCursorRect(visibleRect, cursor: look.isDown && !look.isHand ? .crosshair : .openHand)
  }
  override func keyDown(with event: NSEvent) {
    if pane?.press(event) != true { super.keyDown(with: event) }
  }

  // MARK: Finding a part

  private func distance(_ frame: NSRect, to point: NSPoint) -> CGFloat {
    hypot(max(frame.minX - point.x, 0, point.x - frame.maxX), max(frame.minY - point.y, 0, point.y - frame.maxY))
  }

  func nearest<Part: NSView>(_ parts: [Part], to point: NSPoint) -> Part? {
    parts.min { distance($0.frame, to: point) < distance($1.frame, to: point) }
  }

  /// The page or the writing nearest a point.
  func part(nearest point: NSPoint) -> NSView? { nearest(pages as [NSView] + Array(writings.values), to: point) }
}

extension NSImage {
  /// Its size in pixels: a photo can say it has more than one to a point.
  fileprivate var pixels: CGSize {
    guard let first = representations.first, first.pixelsWide > 0 else { return size }
    return CGSize(width: first.pixelsWide, height: first.pixelsHigh)
  }
}

extension WorkDocument {
  /// Where everything is, and how big each page is inside its sheet.
  struct Plan {
    var size = NSSize.zero
    var frames: [ObjectIdentifier: NSRect] = [:]
    var papers: [ObjectIdentifier: (size: CGSize, turn: Double)] = [:]

    /// Part of the way from another. What wasn't there before is in its place at once.
    func eased(from: Plan, _ share: Double) -> Plan {
      func mix(_ one: CGFloat, _ two: CGFloat) -> CGFloat { one + (two - one) * share }
      var now = self
      now.size = NSSize(width: mix(from.size.width, size.width), height: mix(from.size.height, size.height))
      for (part, to) in frames {
        guard let was = from.frames[part] else { continue }
        now.frames[part] = NSRect(
          x: mix(was.minX, to.minX), y: mix(was.minY, to.minY), width: mix(was.width, to.width),
          height: mix(was.height, to.height))
      }
      for (part, to) in papers {
        guard let was = from.papers[part] else { continue }
        let size = CGSize(width: mix(was.size.width, to.size.width), height: mix(was.size.height, to.size.height))
        now.papers[part] = (size, was.turn + (to.turn - was.turn) * share)
      }
      return now
    }
  }
}
