import Foundation
import Observation
import TeacherKit

/// The Gradebook as it is on screen: what the teacher chose to look at, the sheet the page rules gave for that, and the
/// cell the keyboard is on. Which rows, columns and words there are is the rules' to say (Rules.readSheet); so are the
/// grid's sizes and where a key goes. Nothing here works any of it out.
@MainActor @Observable
final class GradebookModel {
  let desk: Desk
  /// What the page opens on, once the rules have said (model/sheet.ts, `FIRST_CHOICES`). It starts fresh each visit.
  private(set) var choices: Rules.Choices?
  /// The sheet and where everything on it goes. Nil until both are known.
  private(set) var shown: GridShown?
  /// What to say in place of the grid. Nil when there is something to put in it.
  private(set) var empty: Rules.EmptyPage?
  /// The filters that are on, for the toolbar.
  private(set) var chips: [Rules.Chip] = []
  /// The cell the keyboard is on.
  var chosen: Chosen?
  /// Where it is on the sheet as it is now.
  var place: Rules.Place? { shown?.place(of: chosen) }
  /// The box a score is being typed in.
  var box: OpenBox?
  /// What is said beside a cell: what to press, or why a score wasn't saved.
  var said: CellSaid?
  /// How long a refusal is said, as on the web (web/useTip.ts).
  @ObservationIgnored var saysFor: Duration = .seconds(6)
  /// What was just done, for as long as it can be taken back.
  var told: Rules.Told?
  /// How long that is (ui/UndoMessage.tsx).
  @ObservationIgnored var tellsFor: Duration = .seconds(10)
  /// What its Undo does, where that is not a change to the scores.
  var undoTold: (@MainActor () async -> Void)?
  /// What a menu asks before it goes on.
  var asked: MenuQuestion?
  /// Class Results, beside the grid.
  let results: ClassResults
  /// Print Grades, while it is open.
  var printing: PrintGradesModel?
  /// Add Observation, while it is open.
  var observing: Observing?
  /// The Grader, while it is open.
  var grading: Grader?
  @ObservationIgnored let starts = GraderStarts()
  /// The column it was opened in, and whether the student it ends on is to be chosen there.
  @ObservationIgnored var gradedFrom: (rowId: Door.RowId?, isChosen: Bool) = (nil, false)
  /// The keys pressed since it was asked for, until it is open.
  @ObservationIgnored var early: [GridKey]?
  /// There is a change to this class's scores that ⌘Z would take back.
  private(set) var hasUndo = false
  /// Things asked for and not finished. One may be a change, which ⌘Z pressed meanwhile is for.
  @ObservationIgnored private var underWay = 0
  var canUndo: Bool { hasUndo || underWay > 0 }
  /// The room the grid has across, and whether the window is 700 points high or less.
  var room: CGFloat = 0
  @ObservationIgnored private var across: CGFloat = 0
  var isShort = false
  /// What the Filter panel lists, once it has been read.
  var lists: Rules.FilterLists?
  /// The kind of work Show's pointer rests on: in Scores, everything else dims.
  var preview = Rules.Show.all

  /// Puts words on the clipboard, and answers whether they got there.
  @ObservationIgnored var copy: @MainActor (String) -> Bool = Clipboard.put

  /// Saves the score still being typed: the rows and columns are about to change under its box.
  @ObservationIgnored var leaveBox: @MainActor () -> Void = {}
  /// Where a score is on the screen, for what grows out of it. Nil out of sight.
  @ObservationIgnored var onScreen: @MainActor (Chosen) -> NSRect? = { _ in nil }
  /// Whether a key pressed in the grid is still being answered, or waits its turn.
  @ObservationIgnored var isAnswering: @MainActor () -> Bool = { false }

  @ObservationIgnored private var read: Read?
  /// What every visit starts on, unless another page sent the teacher here for something.
  @ObservationIgnored private var first: Rules.Choices?
  @ObservationIgnored private var isTrying = false
  /// The sizes the teacher dragged the names and the titles to, or is dragging them to now.
  @ObservationIgnored var kept = GridMeasure.Kept()
  @ObservationIgnored var isDragging = false
  /// A column is being typed down from its title: every way on from a score is down (web/useGridKeys.ts).
  @ObservationIgnored var isTypingDown = false

  /// The last answer: the sheet, and what was asked for.
  struct Read {
    let classId: Door.ClassId
    let choices: Rules.Choices
    let sheet: Rules.Sheet
    let hasPicker: Bool
    let kept: GridMeasure.Kept
    /// As it was on screen, once it has been.
    var shown: GridShown?
    var view: Rules.View { choices.view }
  }
  @ObservationIgnored private var pressing: Task<Void, Never>?
  @ObservationIgnored var forgetting: Task<Void, Never>?
  @ObservationIgnored var quieting: Task<Void, Never>?
  @ObservationIgnored var resting: Task<Void, Never>?

  init(_ desk: Desk) {
    self.desk = desk
    results = ClassResults(desk)
    results.settled = { [weak self] in if let self, across > 0, room != across { room = across } }
    // The sheet last shown, at once, until this visit's own is read.
    guard let last = desk.lastSheet, last.classId == desk.classId, desk.narrowing == nil else { return }
    (choices, first, read, shown, kept) = (last.choices, last.choices, last, last.shown, last.kept)
  }

  var sheet: Rules.Sheet? { shown?.sheet }

  private func choose(
    view: Rules.View? = nil, order: Rules.RowOrder? = nil, search: String? = nil, show: Rules.Show? = nil,
    filters: Rules.Filters? = nil
  ) {
    guard let now = choices else { return }
    leaveBox()
    choices = Rules.Choices(
      view: view ?? now.view, order: order ?? now.order, search: search ?? now.search,
      filters: filters ?? now.filters, show: show ?? now.show)
  }

  var view: Rules.View {
    get { choices?.view ?? .scores }
    set {
      // Changing it lets go of the cell. Keys still being answered were pressed on that cell, so they are saved first.
      guard isAnswering() else { return turn(to: newValue) }
      Task {
        await finish()
        turn(to: newValue)
      }
    }
  }
  private func turn(to view: Rules.View) {
    choose(view: view)
    chosen = nil
  }
  var search: String {
    get { choices?.search ?? "" }
    set { choose(search: newValue) }
  }
  func sort(_ order: Rules.RowOrder) { choose(order: order) }
  func show(_ show: Rules.Show) {
    rest(on: nil)
    choose(show: show)
  }
  /// The × on a chip.
  func remove(_ chip: Rules.Chip) { choose(filters: chip.without) }
  /// Changes the filters named, and leaves the others.
  func filter(
    categories: [Door.CategoryId]? = nil, competencies: [Door.CompetencyId]? = nil, modules: [Door.ModuleId]? = nil,
    students: [Door.StudentId]? = nil
  ) {
    guard let now = choices?.filters else { return }
    choose(
      filters: Rules.Filters(
        categories: categories ?? now.categories, competencies: competencies ?? now.competencies,
        modules: modules ?? now.modules, students: students ?? now.students,
        assessments: now.assessments))
  }

  /// Reads the class as the teacher has chosen to look at it. An answer to an older question is dropped.
  func read() async {
    guard let classId = desk.classId else { return }
    // The Grader over it changes one score after another, and each would wait for this. `graded` reads as it closes.
    guard grading == nil else { return }
    let rules = desk.door.rules
    let narrowed = choices == nil ? desk.narrowing.flatMap { $0.classId == classId ? $0.filters : nil } : nil
    guard let page = try? await rules.readGradebook(classId, asked: choices, narrowed: narrowed) else { return }
    let (asked, sheet) = (page.choices, page.sheet)
    if choices == nil { (choices, first, desk.narrowing) = (asked, narrowed == nil ? asked : nil, nil) }
    let kept = GridMeasure.Kept(names: page.namesWidth, titles: page.titlesHeight)
    // The server may have named the one just made since.
    if let made = desk.newest { desk.newest = (try? await desk.door.assessmentIdNow(made)) ?? made }
    let chips = await chips(for: asked.filters)
    guard asked == choices, classId == desk.classId else { return }
    self.chips = chips
    if !isDragging { self.kept = kept }
    // A kind of work with nothing left waiting has gone back to All.
    if sheet.show != asked.show { choose(show: sheet.show) }
    read = Read(
      classId: classId, choices: asked, sheet: sheet, hasPicker: asked.view == .competencies && sheet.hasRubrics,
      kept: kept)
    empty = sheet.empty
    await fit()
    backFromQuiz()
    // Undone another way, or changed since: there is nothing left to take back.
    if let told, (try? await rules.toldStands(told)) == false { self.told = nil }
    await readUndo()
    await readLists()
    await results.read()
    // Answers to a quiz don't come with the class. They come in later, and the page reads itself again.
    try? await desk.door.lookForQuizzes(classId)
  }

  private func readUndo() async {
    guard let classId = desk.classId else { return }
    hasUndo = ((try? await desk.door.lastChange(classId)) ?? nil) != nil
  }

  /// Asks again for a class that didn't load, once at a time.
  func tryAgain() async {
    guard !isTrying, let classId = desk.classId else { return }
    isTrying = true
    defer { isTrying = false }
    try? await desk.door.readClassAgain(classId)
    await read()
  }

  /// How much room the grid has. While Class Results slides that changes with every frame, and it is sized once, after.
  func has(room now: CGFloat) {
    across = now
    if !results.isSliding { room = now }
  }

  /// Sizes the grid for the room it has: the names' width, the titles' height and the rows' (model/gridSize.ts).
  func fit() async {
    guard let read, room > 0 else { return }
    let measured = GridMeasure.of(
      read.sheet, read.view, gridWidth: room, isShort: isShort, kept: kept)
    guard let sizes = try? await desk.door.rules.sizesOf(measured), read.sheet == self.read?.sheet else { return }
    let layout = GridLayout(read.sheet, read.view, sizes, hasPicker: read.hasPicker, isShort: isShort)
    shown = GridShown(classId: read.classId, sheet: read.sheet, layout: layout)
    // Each visit starts on the first choices, so only a sheet read for those is kept for the next.
    guard read.choices == first else { return }
    desk.lastSheet = read
    desk.lastSheet?.shown = shown
  }

  /// An arrow or Tab in the grid, one at a time in the order they were pressed. `leaves` is called when Tab goes past
  /// either end of a row, with whether it was going back.
  func press(_ key: String, shift: Bool, leaves: @escaping @MainActor (Bool) -> Void) {
    inTurn(changes: false) { [self] in
      isTypingDown = false
      guard let shown, shown.layout.rows > 0, !shown.layout.columns.isEmpty else { return }
      let step = try? await desk.door.rules.stepped(
        shown.layout.view, at: shown.place(of: chosen), key: key, hasShift: shift, rows: Double(shown.layout.rows),
        columns: Double(shown.layout.columns.count))
      if let next = step?.place.flatMap(shown.chosen(at:)) { go(to: next) }
      if step?.leaves == true { leaves(shift) }
    }
  }

  /// One thing at a time, in the order asked: a move and a score typed after it land in that order. A move `changes`
  /// nothing Undo could take back.
  func inTurn(changes: Bool = true, _ work: @escaping @MainActor () async -> Void) {
    let last = pressing
    if changes { underWay += 1 }
    pressing = Task {
      await last?.value
      await work()
      guard changes else { return }
      await readUndo()
      underWay -= 1
    }
  }

  /// Saves the score still in its box, and waits for everything asked, with the keys that are waiting on it.
  func finish() async {
    await grading?.finish()
    await turnsTaken()
    leaveBox()
    await turnsTaken()
  }

  private func turnsTaken() async {
    var last: Task<Void, Never>?
    repeat {
      last = pressing
      await last?.value
    } while last != pressing
  }
}
