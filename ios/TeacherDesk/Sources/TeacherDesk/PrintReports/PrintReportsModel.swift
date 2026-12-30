import AppKit
import Foundation
import Observation
import TeacherKit

/// The pages that are to print, as the web view gives them. The engine keeps them as they came.
private struct PagesToPrint: Decodable {
  let name: String
  let copy: PagesKept
}
private struct PagesKept: Decodable {
  let paper: Rules.PaperSize
  let students: [PrintedStudent]
}
private struct CopyOpened: Decodable { let paper: Rules.PaperSize }
private struct PrintedStudent: Decodable {
  let html: String
}

/// One class's Print Reports as it is on screen. The pages work everything out (ReportCanvas): this keeps what they last
/// said, and does what is the Mac's own, the printing and the copies kept of it.
@MainActor @Observable
final class PrintReportsModel {
  /// What the foot of the page says after a print.
  struct After {
    /// The copy kept of it, which Didn't Print takes away. Nil for a copy printed again.
    let copyId: String?
  }

  /// One press of Print, and the choices it was for.
  private struct Press: Equatable {
    let id = UUID()
    let choice: [String]
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var state: Rules.PrintPageState?
  private(set) var hasFailed = false
  private(set) var copies: [Door.CopyListed] = []
  /// The printed copy on screen, '' for the reports as they are now.
  var copyId: String { state?.copyId ?? "" }
  /// Goes up with each copy asked for. One that comes in after another was asked for is not shown.
  @ObservationIgnored private var copyTurn = 0
  private(set) var copyPaper = Rules.PaperSize.letter
  private(set) var grades: [Door.StudentId: [Door.RosterBadge]] = [:]
  var elsewhere: Rules.WordingElsewhere?
  var after: After?
  /// Hide Panels, for this visit.
  var isHidden = false
  /// On a narrow window the panel opens over the pages.
  var isPanelOpen = false
  // The Print box.
  var isBoxOpen = false
  var drafts: Rules.DraftsAsked?
  var isAskingStale = false
  private(set) var hasNotReturned = false
  private(set) var isPrinting = false
  /// The print under way, until Cancel.
  @ObservationIgnored private var press: Press?
  /// What the app itself did, with its Undo. The pages say theirs in `state`.
  private(set) var told: WriteCommentsModel.Told?

  /// Made when it is first wanted: SwiftUI makes a model each time it looks at the tab, and keeps the first.
  @ObservationIgnored lazy var canvas: ReportCanvas = {
    let canvas = desk.reportsKept.takeWarm(classId) ?? ReportCanvas(desk, classId)
    canvas.told = { [weak self] in self?.heard($0) }
    canvas.lost = { [weak self] in self?.hasFailed = true }
    return canvas
  }()
  @ObservationIgnored private var asked: Rules.ReportsAsked
  @ObservationIgnored private var nameWas = false
  @ObservationIgnored private var paper: ReportPaper?

  init(_ desk: Desk, _ classId: Door.ClassId, report: Double) {
    (self.desk, self.classId) = (desk, classId)
    asked = Rules.ReportsAsked(picks: nil, found: nil, report: report, hasOthers: false)
  }

  var rules: Rules { desk.door.rules }
  var report: Double { asked.report }

  func open() async {
    hasFailed = false
    asked.hasOthers = (try? await rules.readHasOthers(classId)) ?? false
    await canvas.open(asked, typed: desk.drafts(of: classId))
    pickWanted()
    Task { try? await desk.door.loadCopies(classId) }
  }

  func close() {
    // A check under way, with the page gone, opens no print window.
    (isBoxOpen, isAskingStale, drafts, press) = (false, false, nil, nil)
    Task { [canvas] in await canvas.leave() }
    paper?.close()
    paper = nil
  }

  private func heard(_ now: Rules.PrintPageState) {
    let was = state
    state = now
    pickWanted()
    if now.told != nil, now.told != was?.told { told = nil }
    desk.keep(now.drafts, of: classId, report: now.report)
    if !now.elsewhere.isEmpty, now.elsewhere != was?.elsewhere { openElsewhere(now.elsewhere) }
  }

  /// The engine has changed.
  func refresh() async {
    await canvas.refresh()
    if let now = try? await rules.readCopiesOf(classId, report: report), copies != now { copies = now }
    let beside = (try? await rules.readGradesTo(classId, report: report)) ?? []
    grades = Dictionary(beside.map { ($0.studentId, $0.badges) }) { first, _ in first }
  }

  func show(report: Double) async {
    guard report != asked.report else { return }
    asked.report = report
    await open(copy: "")
    await canvas.ask(asked)
    await refresh()
  }

  /// Whom the class list's search has found. Nil for everyone.
  func find(_ found: [Door.StudentId]?) {
    guard asked.found != found else { return }
    asked.found = found
    Task { await canvas.ask(asked) }
  }

  /// A name in the student list picks that student's report alone.
  func pick(_ id: Door.StudentId) {
    desk.reportsKept.wanted = id
    pickWanted()
  }

  /// Pressed before the pages have that student, it waits: they are open a moment before they can be asked for anything.
  private func pickWanted() {
    guard let id = desk.reportsKept.wanted, canvas.isOpen, state?.students.contains(where: { $0.id == id }) == true
    else { return }
    desk.reportsKept.wanted = nil
    does("pickOnly", id.rawValue)
  }

  func does(_ name: String, _ asked: String...) {
    Task {
      await canvas.does(name, asked)
      // What opens a box to type in on the pages gives them the keyboard.
      if ["editWords", "writeThem"].contains(name) { canvas.view.window?.makeFirstResponder(canvas.view) }
    }
  }

  /// ⌘Z. In a comment being typed on the pages, it is the comment's.
  func undoLast() {
    Task {
      if await canvas.isTypedIn() { canvas.view.undoManager?.undo() } else { await canvas.does("undoLast") }
    }
  }

  /// A part let go on another goes just above it. Moved down onto the last, it goes last. False when it can't go there.
  func move(_ key: String, onto other: Rules.PartKey) -> Bool {
    let movable = (state?.panel.on ?? []).filter(\.canMove).map(\.key)
    guard let from = movable.firstIndex(where: { $0.rawValue == key }), let to = movable.firstIndex(of: other),
      from != to
    else { return false }
    does("movePart", key, to == movable.count - 1 ? "" : other.rawValue)
    return true
  }

  // MARK: Messages

  func takeBack() {
    if let last = told {
      told = nil
      last.undo?()
    } else {
      does("undo")
    }
  }

  func forget() { if told == nil { does("forget") } else { told = nil } }

  // MARK: Copies

  /// Shows a printed copy, or with '' the reports as they are now. Whose pages it opens on, and what closes it, are the web's
  /// rules (features/print-reports/model/copies.ts).
  func open(copy id: String) async {
    copyTurn += 1
    let turn = copyTurn
    let text = id.isEmpty ? "" : (try? await rules.copyOpened(classId, id: id)) ?? ""
    guard turn == copyTurn else { return }
    if let copy = try? JSONDecoder().decode(CopyOpened.self, from: Data(text.utf8)) { copyPaper = copy.paper }
    await canvas.show(copy: text)
  }

  func didNotPrint() {
    if let id = after?.copyId { Task { try? await desk.door.dropCopy(classId, id: id) } }
    after = nil
  }

  // MARK: Printing

  /// The button on the bar: the Print box, or the copy on screen again.
  func print(in panel: PrintPanel) async {
    after = nil
    if !copyId.isEmpty { return await printCopy(in: panel) }
    guard await canvas.does("mayPrint") == "true" else { return }
    let before = (try? await rules.readPrintedBefore(classId, report: report)) ?? "{}"
    await canvas.does("openBox", [before])
    (hasNotReturned, nameWas, isBoxOpen) = (false, state?.box?.isFirstName ?? false, true)
  }

  /// Cancel: the Name goes back to what the class had.
  func closeBox(isDone: Bool = false) {
    if !isDone, let box = state?.box, box.isFirstName != nameWas { does("setFirstName", "\(nameWas)") }
    isBoxOpen = false
    (press, isPrinting) = (nil, false)
    does("closeBox")
  }

  /// Print in the box. A draft the reports would leave out is asked about first.
  func printBox(in panel: PrintPanel) async {
    guard let box = state?.box, !isPrinting else { return }
    hasNotReturned = false
    drafts = (try? await rules.readDraftsLeftOut(classId, report: report, students: box.students)) ?? nil
    if drafts == nil { await printChecked(begin(), in: panel) }
  }

  func returnThenPrint(in panel: PrintPanel) async {
    drafts = nil
    let press = begin()
    guard (try? await rules.draftsReturned()) == true else {
      end(press)
      return hasNotReturned = true
    }
    await canvas.refresh()
    await printChecked(press, in: panel)
  }

  func printWithoutDrafts(in panel: PrintPanel) async {
    drafts = nil
    await printChecked(begin(), in: panel)
  }

  private var choice: [String] {
    [state?.box?.who ?? "", "\(state?.box?.isFirstName ?? false)", state?.paper.rawValue ?? ""]
  }

  private func begin() -> Press {
    let new = Press(choice: choice)
    (press, isPrinting) = (new, true)
    return new
  }

  private func end(_ one: Press) { if press == one { (press, isPrinting) = (nil, false) } }

  /// Checks the class is up to date. When it can't, the teacher is asked. Another choice, or Cancel, ends the print
  /// meanwhile: it doesn't go when the box is opened again.
  private func printChecked(_ one: Press, in panel: PrintPanel) async {
    defer { end(one) }
    let isSure = (try? await desk.door.isUpToDate(classId)) == true
    if isSure { await canvas.refresh() }
    guard press == one, isBoxOpen, choice == one.choice else { return }
    guard isSure else { return isAskingStale = true }
    await printNow(in: panel)
  }

  /// Prints exactly the pages it then keeps. Cancelled in the Mac's print window, nothing is kept, and the box stays.
  /// A Return the server refused prints nothing, and the box says so.
  func printNow(in panel: PrintPanel) async {
    guard (try? await rules.isStillReturned()) == true else { return hasNotReturned = true }
    guard isBoxOpen, let text = await canvas.does("pages"),
      let pages = try? JSONDecoder().decode(PagesToPrint.self, from: Data(text.utf8)),
      let copy = (try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])?["copy"],
      let kept = try? JSONSerialization.data(withJSONObject: copy),
      await send(pages.copy.students.map(\.html), on: pages.copy.paper, named: pages.name, in: panel)
    else { return }
    let id = try? await rules.copyKept(String(bytes: kept, encoding: .utf8) ?? "")
    if state?.box?.who == "changed" { await canvas.does("keepPicked") }
    closeBox(isDone: true)
    after = After(copyId: id)
  }

  private func printCopy(in panel: PrintPanel) async {
    guard let text = await canvas.does("copyPages"),
      let pages = try? JSONDecoder().decode([String].self, from: Data(text.utf8)), !pages.isEmpty
    else { return }
    let name = "\(Rules.PrintReportsLabels.printReports) – \(copies.first { $0.id == copyId }?.name ?? "")"
    if await send(pages, on: copyPaper, named: name, isCopy: true, in: panel) { after = After(copyId: nil) }
  }

  /// `isCopy`: the pages wear their own styles, kept from the page and from each other's in a shadow each, as on screen. A
  /// copy today's app printed has only those.
  private func send(
    _ pages: [String], on size: Rules.PaperSize, named name: String, isCopy: Bool = false, in panel: PrintPanel
  ) async -> Bool {
    guard let window = NSApp.keyWindow ?? NSApp.mainWindow ?? canvas.view.window else { return false }
    if paper == nil { paper = await ReportPaper.open(desk.resources) }
    guard let paper else { return false }
    let put =
      isCopy
      ? """
      document.body.replaceChildren(...pages.map(html => {
        const at = document.createElement('div');
        at.attachShadow({ mode: 'open' }).innerHTML = html;
        return at;
      }));
      """ : "document.body.innerHTML = pages.join('')"
    do { try await paper.run(put, ["pages": pages]) } catch { return false }
    return await paper.print(on: size, named: name, in: panel, over: window)
  }

  // MARK: A form's words in the teacher's other classes

  private func openElsewhere(_ part: String) {
    Task {
      // Their setups are saved whole, so each class is read before anything can be put in it.
      try? await desk.door.readClassesIn(classId)
      elsewhere = (try? await rules.readWordingElsewhere(classId, part: part)) ?? nil
    }
  }

  func use(in classes: [Door.ClassId]) {
    guard let part = state?.elsewhere, !part.isEmpty else { return }
    closeElsewhere()
    Task {
      guard let words = try? await rules.wordingUsedIn(classId, part: part, ids: classes), !words.isEmpty else {
        return
      }
      told = WriteCommentsModel.Told(words: words) { [rules] in Task { try? await rules.wordingTakenBack() } }
    }
  }

  func closeElsewhere() {
    elsewhere = nil
    does("closeElsewhere")
  }
}
