import Foundation
import Observation
import TeacherKit

/// One class's Assignments as they are on screen. Every word is the page rules' (features/assignments/model), read in
/// one answer (features/assignments/mac/page.ts). Another visit or another class has a model of its own, with every card
/// closed.
@MainActor @Observable
final class AssignmentsModel {
  typealias Change = @MainActor (Rules, Rules.WorkAsked) async throws -> Rules.WorkAsked
  /// What the page is read for. A change in it reads again.
  struct Asked: Hashable {
    let version: Int
    let presses: Int
  }
  /// What stands over the page.
  enum Over: Identifiable {
    case deleted, bringIn, rubrics
    case print(PrintWork)
    /// Groups Asking, and Change Groups on one of them or on the card's own.
    case asking(Door.AssessmentId)
    case change(Door.AssessmentId, asked: String?)
    /// A card's rubric, for its kept comments.
    case editRubric(Talking)

    var id: String {
      switch self {
      case .deleted: "deleted"
      case .bringIn: "bringIn"
      case .rubrics: "rubrics"
      case .print(let work): work.id
      case .asking(let id): "asking|\(id.rawValue)"
      case .change(let id, let asked): "change|\(id.rawValue)|\(asked ?? "")"
      case .editRubric: "editRubric"
      }
    }
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var page: Rules.WorkPage?
  /// The page without its cards. Each is told only when it changes.
  private(set) var tools: WorkTools?
  private(set) var folds = WorkTools.Folds()
  /// What waits in each quiz.
  private(set) var quizzes: [Door.AssessmentId: Rules.QuizCardLine] = [:]
  /// Each open card's grading, by its work.
  private(set) var grading: [Door.AssessmentId: Rules.OpenCard] = [:]
  /// What is typed in the cards, and not saved yet.
  let boxes = TypedBoxes<CardBox>()
  let offers = CardOffers()
  /// The recording that plays.
  let deck: CardDeck
  /// The choice of Show's the pointer rests on: what it would hide fades.
  var preview: Rules.WorkShow?
  /// Said over the page for a while.
  private(set) var told: Rules.WorkTold?
  var asked: MenuQuestion?
  var over: Over?
  /// The reading benchmark whose class sheet is on its way to the printer.
  var sheet: Door.AssessmentId?
  /// A student's own page, at a piece of work.
  var previewing: StudentPreview?
  var grader: Grader?
  var wall: WorkWall?
  var observing: Observing?
  let results: ClassResults
  let opening = CardOpening()
  /// A save that stops to ask, such as copies added from another class.
  let talking: Talking
  /// The module just made: its name is ready to type over.
  var made: Door.ModuleId?
  /// What a link to the page asked for, brought into view once.
  private(set) var linked: Door.AssessmentId?
  /// A card another page asked to print. How is the card's to say, once it is here.
  @ObservationIgnored private var toPrint: Door.AssessmentId?
  /// What is dragged, by its grip, and where it would land.
  var moved: MovedWork?
  var landing: Landing?
  @ObservationIgnored var holding: Holding?
  /// The class list as it is searched, and the name just pressed there.
  @ObservationIgnored var order: [Door.StudentId] = []
  @ObservationIgnored var justPicked: Door.StudentId?
  /// Where the keyboard is in the open cards, and where it was as ← or → went to another student.
  @ObservationIgnored var keyboard: CardPlace?
  @ObservationIgnored var carried: CardPlace?

  /// The last piece deleted on this visit, which ⌘Z puts back, and the heading the keyboard goes to once one has gone.
  var lastDeleted: Door.ChangeId?
  var nextHead: String?

  private var presses = 0
  @ObservationIgnored private var quizzesAsked: QuizzesAsked?
  /// What was pressed and not yet done to what the page is asked.
  @ObservationIgnored private var waiting: [Change] = []
  /// What the teacher has asked of the page on this visit.
  @ObservationIgnored private(set) var ask: Rules.WorkAsked?
  /// What every visit starts on, unless a link led here.
  @ObservationIgnored private var first: Rules.WorkAsked?
  @ObservationIgnored private var isLinked = false
  @ObservationIgnored private var last: Task<Void, any Error>?
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var forgetting: Task<Void, Never>?

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    results = ClassResults(desk)
    talking = Talking(desk)
    deck = CardDeck(desk)
    let link = desk.workLink.flatMap { $0.classId == classId ? $0 : nil }
    desk.workLink = nil
    linked = link?.open
    waiting = [{ rules, _ in try await rules.openWork(link?.open, show: link?.show) }]
    if let student = link?.student { waiting.append { try await $0.pickStudent($1, student: student) } }
    boxes.save = { [weak self] in try await self?.save($1, in: $0) }
    talking.tell = { [weak self] in self?.tell($0) }
    if let id = link?.open, let grade = link?.grade, !grade.isEmpty { self.grade(id, only: grade) }
    if let id = link?.open, link?.isAsking == true { over = .asking(id) }
    if let id = link?.open, let opened = link?.wall {
      wall = WorkWall(desk, classId, id, isAfterAddWork: opened == .afterAddWork)
    }
    toPrint = link?.print
    isLinked = link != nil
    if !isLinked, let was = desk.pages.last(Rules.WorkPage.self, in: classId) { put(was) }
  }

  var shown: Rules.WorkList? { page?.list }
  var readFor: Asked { Asked(version: desk.version, presses: presses) }
  var rules: Rules { desk.door.rules }
  var student: Door.StudentId? { tools?.asked.student }

  /// The class's work is on its way.
  var isComing: Bool {
    guard let shown else { return true }
    return shown.empty == nil && !shown.hasNoMatch && cards.isEmpty && shown.folders.isEmpty
  }

  var cards: [Rules.WorkCard] { (shown?.folders.flatMap(\.cards) ?? []) + (shown?.loose ?? []) }

  // MARK: Reading

  /// Does this to what the page is asked, on what the last press left, so two quick ones both count.
  func change(_ change: @escaping Change) {
    waiting.append(change)
    presses += 1
  }

  /// One read at a time.
  func read() async throws {
    let read = Task { [last] in
      _ = await last?.result
      repeat {
        var next = ask ?? Rules.WorkAsked.nothing
        while !waiting.isEmpty { next = try await waiting.removeFirst()(rules, next) }
        let now = try await rules.readWorkPage(classId, asked: next)
        if ask == nil, !isLinked { first = now.asked }
        ask = now.asked
        // A card stays shut until it has its students, but not for long.
        let slow = Task {
          try await Task.sleep(for: .milliseconds(150))
          if !Task.isCancelled { show(now) }
        }
        await readOpened(now)
        await readQuizzes(now)
        slow.cancel()
        show(now)
        if now.asked == first { desk.pages.keep(now, in: classId) }
      } while !waiting.isEmpty
      if let id = toPrint, let card = cards.first(where: { $0.id == id }) {
        toPrint = nil
        choose("print", on: card)
      }
      await letGo()
    }
    last = read
    try await read.value
    await results.read()
  }

  /// The line on each quiz's card, asked for once at each change to the class: a card pressed open has nothing new to say.
  private func readQuizzes(_ now: Rules.WorkPage) async {
    let asked = QuizzesAsked(version: desk.version, ids: (now.list.folders.flatMap(\.cards) + now.list.loose).map(\.id))
    guard asked != quizzesAsked, let lines = try? await rules.readQuizLines(classId, ids: asked.ids) else { return }
    quizzesAsked = asked
    if quizzes != lines { quizzes = lines }
  }

  private struct QuizzesAsked: Equatable {
    let version: Int
    let ids: [Door.AssessmentId]
  }

  private func put(_ now: Rules.WorkPage) {
    let folds = WorkTools.Folds(mayExpand: now.list.mayExpand, mayCollapse: now.list.mayCollapse)
    let tools = WorkTools(now)
    page = now
    if self.tools != tools { self.tools = tools }
    if self.folds != folds { self.folds = folds }
  }

  private func show(_ now: Rules.WorkPage) {
    if page != now { put(now) }
    if waiting.isEmpty { opening.isDrawn() }
  }

  /// The class's work may only have come now. The data layer keeps its own wait between looks.
  func look() async {
    guard !desk.isLocked, !desk.isOffline else { return }
    try? await desk.door.askForSentWork(classId)
    try? await desk.door.lookForQuizzes(classId)  // for the line on a quiz's card
  }

  /// Once as the page opens, as on the web: nothing paces this one, and its answer is itself a change, so asked at each
  /// change it would ask the server without end.
  func lookForAsking() async {
    guard !desk.isLocked, !desk.isOffline else { return }
    try? await desk.door.lookForAsking(classId)
  }

  /// A message goes once its change no longer stands.
  private func letGo() async {
    let open = Set(cards.filter(\.isOpen).map(\.id))
    grading = grading.filter { open.contains($0.key) }
    if let change = told?.change, (try? await desk.door.canUndo(change)) == false { told = nil }
  }

  /// A card just opened has its grading read before it is drawn, so it opens with everything in it.
  private func readOpened(_ now: Rules.WorkPage) async {
    for card in now.list.folders.flatMap(\.cards) + now.list.loose where card.isOpen && !card.isDraft {
      guard grading[card.id] == nil else { continue }
      if let early = opening.early(card.id, for: .init(desk.version, now.asked, card)) {
        grading[card.id] = early
        continue
      }
      grading[card.id] = try? await rules.readOpenCard(
        classId, assessmentId: card.id, asked: now.asked, shown: card.students)
    }
  }

  func readGrading(_ card: Rules.WorkCard) async {
    guard card.isOpen, !card.isDraft, let ask else { return }
    let now = try? await rules.readOpenCard(classId, assessmentId: card.id, asked: ask, shown: card.students)
    if let now, grading[card.id] != now { grading[card.id] = now }
  }

  func readGrading(_ id: Door.AssessmentId) async {
    if let card = cards.first(where: { $0.id == id }) { await readGrading(card) }
  }

  // MARK: Folders and cards

  /// By its key: the server may have named its work since.
  func press(_ card: Rules.WorkCard) {
    opening.press(card.key, isOpen: card.isOpen)
    change { [weak self] rules, asked in
      guard let now = self?.cards.first(where: { $0.key == card.key }) else { return asked }
      return try await rules.pressCard(asked, id: now.id)
    }
    Task { try? await desk.door.askForSentWork(classId) }
  }

  func press(_ folder: Rules.WorkFolder) {
    made = nil
    opening.press(folder.key, isOpen: folder.isOpen)
    change { [weak self] rules, asked in
      guard let self else { return asked }
      // As the press before left it.
      let now = try await rules.readWorkPage(classId, asked: asked)
      guard let folder = now.list.folders.first(where: { $0.key == folder.key }) else { return asked }
      let next = try await rules.pressFolder(asked, folder: folder.pressed)
      if !now.opensFolders { try await desk.door.keepFolderClosed(classId, key: folder.key, isClosed: folder.isOpen) }
      return next
    }
  }

  /// Asks again for a class that didn't load.
  func tryAgain() { Task { try? await desk.door.trySavingAgain() } }

  // MARK: Doing

  func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  /// Does it, and asks first where the rules say so.
  func act(_ ask: @escaping @MainActor (Rules, Bool) async throws -> Rules.WorkAnswer) {
    inTurn { [self] in
      guard let answer = try? await ask(rules, false) else { return }
      take(answer)
      guard let question = answer.question else { return }
      asked = MenuQuestion(question: question) { [self] in
        if let sure = try? await ask(rules, true) { take(sure) }
      }
    }
  }

  private func take(_ answer: Rules.WorkAnswer) {
    tell(answer.told)
    if let copy = answer.opens { change { try await $0.openCard($1, id: copy) } }
  }

  /// Says what was done, with its Undo. Another message with an Undo sends a Return still waiting on its own.
  func tell(_ told: Rules.WorkTold?) {
    guard let told else { return }
    if told.change != nil, !told.isReturn { Task { try? await desk.door.returnNow() } }
    self.told = told
    forgetting?.cancel()
    forgetting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(told.lasts))
      if !Task.isCancelled, self?.told == told { self?.told = nil }
    }
  }

  func takeBack() {
    guard let change = told?.change else { return }
    told = nil
    if lastDeleted == change { lastDeleted = nil }
    inTurn { [desk] in _ = try? await desk.door.undoChange(change) }
  }
}

extension AssignmentsModel {
  // MARK: Boxes

  private func save(_ text: String, in box: CardBox) async throws {
    let cell = box.cell
    switch box.what {
    case .score(let called): tell(try await rules.cardScoreLeft(cell, text: text, name: called))
    case .comment: tell(try await rules.cardCommentLeft(cell, text: text))
    case .row(let row, let which):
      tell(try await rules.cardRowCommentLeft(cell, rowId: row, which: which, text: text))
    case .number(let window, let field):
      tell(try await rules.cardNumberLeft(cell, window: window, field: field, text: text))
    }
    await readGrading(cell.assessmentId)
  }

  /// Saves whatever is still in a box, and waits for all that was asked: the app is quitting, or the page is left.
  func finish() async {
    await boxes.finish()
    await turn?.value
  }
}

extension AssignmentsModel {
  func cell(_ id: Door.AssessmentId, _ student: Door.StudentId) -> Door.Cell {
    Door.Cell(classId: classId, studentId: student, assessmentId: id)
  }
}

extension Rules.WorkAsked {
  /// Before the rules have said what a visit starts with.
  static let nothing = Rules.WorkAsked(
    open: [], isUngroupedShown: false, search: "", categories: [], isUngradedOnly: false, show: .all, listed: [:],
    student: nil, isAllOpen: false, closed: [], closedFound: [], byCompetency: [])
}

extension Rules.WorkFolder {
  /// As a press on it is handed over.
  var pressed: Rules.PressedFolder {
    Rules.PressedFolder(key: key, isOpen: isOpen, cards: cards.map { Rules.PressedCard(id: $0.id) })
  }
}
