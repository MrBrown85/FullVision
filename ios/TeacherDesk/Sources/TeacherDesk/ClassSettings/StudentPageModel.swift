import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// The Student Page tab: its switches, the class's cards, and what each student sees
/// (features/class-settings/web/StudentPageTab.tsx, useCards.ts, useMakeCards.tsx).
@MainActor @Observable
final class StudentPageModel {
  /// Which part a change is of: what it says shows beside it.
  enum Part { case page, returns }
  enum Doing { case nothing, reading, making }
  /// The cards just made. Their codes are only here, and go when the page does, or after ten minutes.
  struct Held {
    let faces: [Rules.CardFaceNow]
    var isShown: Bool
    let until = Date.now.addingTimeInterval(600)
  }
  struct Asked: Equatable {
    let version: Int
    let cards: [Door.PageCard]?
    let filter: Rules.FilterId
    let opened: Door.StudentId?
    let named: [Door.PageCard]
  }

  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  private(set) var now: Rules.StudentPageNow?
  private(set) var said: [Part: String] = [:]
  private(set) var doing = Doing.nothing
  /// The cards couldn't be read.
  private(set) var hasFailed = false
  /// Why the last press made none.
  private(set) var problem = ""
  private(set) var held: Held?
  /// "2 cards went to the printer. Print Again works until…"
  private(set) var heldSays = ""
  var filter = Rules.FilterId.all { didSet { ticked = [] } }
  var ticked: Set<Door.StudentId> = []
  var opened: Door.StudentId?
  /// Whom Preview as Student shows.
  var previewed: Door.StudentId?
  var preview: StudentPreview?
  var isShowing = false
  var isStickering = false
  private var cards: [Door.PageCard]?
  /// The cards the last presses named.
  private var named: [Door.PageCard] = []
  /// A press makes an answer asked for before it too old to use.
  @ObservationIgnored private var turn = 0
  /// The teacher's visit to the tab. Nil once they have left it: an answer that comes later does nothing.
  @ObservationIgnored private var visit: UUID?

  init(_ desk: Desk, _ classId: Door.ClassId, _ talk: SettingsTalk) {
    (self.desk, self.classId, self.talk) = (desk, classId, talk)
  }

  private var door: Door { desk.door }
  private var rules: Rules { desk.door.rules }
  var asked: Asked { Asked(version: desk.version, cards: cards, filter: filter, opened: opened, named: named) }
  var hasNamed: Bool { !named.isEmpty }
  var isBusy: Bool { doing != .nothing }
  /// Only those on the screen: a change never reaches a student the teacher can't see.
  var picked: [Door.StudentId] { (now?.lines ?? []).map(\.student.id).filter(ticked.contains) }

  func read() async throws {
    let now = try await rules.readStudentPageTab(
      classId, cards: cards, filter: filter, opened: opened, named: doing == .nothing ? named : [])
    if !Task.isCancelled { self.now = now }
  }

  /// Reads the cards as the tab opens and again each minute, and lets the codes go when it is left.
  func watch() async {
    try? await door.askForOptions(classId)
    while !Task.isCancelled {
      if now?.switches.isOn != false, doing == .nothing { await readCards() }
      for _ in 0..<60 where !Task.isCancelled {
        try? await Task.sleep(for: .seconds(1))
        if let held, held.until < .now { drop() }
      }
    }
  }

  func came() { visit = UUID() }

  /// Nothing more is asked, changed, made or printed for a teacher who has gone.
  func left() {
    (visit, said, doing) = (nil, [:], .nothing)
    turn += 1
    drop()
    Task { try? await door.stopMaking() }
  }

  private func drop() { (held, heldSays, isShowing) = (nil, "", false) }

  func readCards() async {
    turn += 1
    let mine = turn
    doing = .reading
    let read = (try? await door.readCards(classId)) ?? nil
    guard mine == turn else { return }
    if let read { cards = read }
    (doing, hasFailed) = (.nothing, read == nil)
  }

  // MARK: The switches

  /// What returns drafts counts them first, and asks.
  func change(_ part: Part, _ change: Door.PageChange) async {
    let mine = visit
    said[part] = Labels.changing
    if (try? await door.releasesDrafts(change)) == true {
      let count = (try? await door.countDrafts(classId)) ?? nil
      guard mine == visit else { return }
      guard let drafts = count else { return said[part] = Labels.couldNotCount }
      said[part] = nil
      do {
        let asks = try await rules.askDrafts(drafts)
        guard mine == visit else { return }
        await talk.ask(asks) { [weak self] in await self?.make(part, change) }
      } catch {}
      return
    }
    await make(part, change)
  }

  private func make(_ part: Part, _ change: Door.PageChange) async {
    let mine = visit
    said[part] = Labels.changing
    let isMade = (try? await door.changePage(classId, change: change)) == true
    guard mine == visit else { return }
    said[part] = isMade ? nil : Labels.couldNotChange
    if isMade, change.isOn == true { await readCards() }
  }

  func set(_ extra: Door.Extra, _ isOn: Bool) {
    Task { try? await door.setExtra(classId, extra: extra, isOn: isOn) }
  }

  // MARK: What students see

  /// Changes what students see, with one Undo for all of them. Those already so are left out.
  func change(_ ids: [Door.StudentId], _ change: Door.SeenChange) {
    Task {
      guard let plan = (try? await rules.planSeen(classId, ids: ids, change: change)) ?? nil else { return }
      try? await door.changeStudents(classId, ids: plan.ids, change: change)
      talk.say(plan.says) { [door, classId] in
        for back in plan.backs { try? await door.changeStudents(classId, ids: back.ids, change: back.change) }
      }
    }
  }

  func openPreview(of id: Door.StudentId, isLearning: Bool = false) {
    guard let student = now?.students.first(where: { $0.id == id }) else { return }
    preview = StudentPreview(desk, classId, id, student.name, tab: isLearning ? .learning : nil)
  }

  // MARK: The cards

  /// The page looks at the cards again each minute. A press then waits for that: it was dropped, with nothing said.
  private func looked() async {
    while doing == .reading { try? await Task.sleep(for: .milliseconds(20)) }
  }

  /// Makes cards, one press at a time. `print` is given them once they are made, unless they are to be shown here.
  func make(
    _ press: Rules.CardsPress, _ ids: [Door.StudentId] = [], isShown: Bool = false,
    print: @escaping @MainActor ([Rules.CardFaceNow]) async -> Void
  ) async {
    let mine = visit
    await looked()
    guard doing == .nothing, let cards,
      let plan = try? await rules.planCards(classId, cards: cards, press: press, ids: ids, isShown: isShown),
      mine == visit
    else { return }
    await talk.ask(plan.asks, isDanger: true) { [weak self] in
      guard let self, let faces = await send(plan.cards, isShown: isShown) else { return }
      if press == .many { ticked = [] }
      if isShown { isShowing = true } else { await print(faces) }
    }
  }

  private func send(_ asks: [Door.CardAsk], isShown: Bool) async -> [Rules.CardFaceNow]? {
    guard let mine = visit else { return nil }
    await looked()
    guard mine == visit, doing == .nothing, let before = cards, !asks.isEmpty else { return nil }
    turn += 1
    drop()
    (doing, problem) = (.making, "")
    let replaced = Set(asks.compactMap(\.replaces))
    named += before.filter { replaced.contains($0.id) }
    let made = (try? await door.makeCardsNow(classId, asks: asks)) ?? []
    let after = try? await rules.afterMaking(classId, before: before, made: made, asks: Double(asks.count))
    let site = String(Today.at("/").absoluteString.dropLast())
    let faces = (try? await rules.cardFaces(classId, cards: after?.toHandOut ?? [], site: site)) ?? []
    guard mine == visit else { return nil }
    (cards, doing, problem) = (after?.cards ?? before, .nothing, after?.problem ?? Labels.couldNotLoad)
    if !faces.isEmpty {
      held = Held(faces: faces, isShown: isShown)
      await sayHeld()
      try? await door.markPrinted(classId, cards: after?.toHandOut.map(\.card) ?? [])
    }
    // Anything short of every card: this list may be wrong, so it is read again before the next press.
    if faces.count < asks.count { await readCards() }
    return faces.isEmpty ? nil : faces
  }

  private func sayHeld() async {
    guard let held else { return heldSays = "" }
    heldSays = (try? await rules.heldSaid(Double(held.faces.count), isShown: held.isShown)) ?? ""
  }

  func printAgain(_ print: @MainActor ([Rules.CardFaceNow]) async -> Void) async {
    held?.isShown = false
    await sayHeld()
    if let held { await print(held.faces) }
  }

  func unlock(_ id: String) { send { try await $0.unlockOneCard($1, id: id) } }
  func unlockAll() { send { try await $0.unlockAllCards($1) } }
  func stop(on day: String?) {
    guard day != now?.until.chosen else { return }
    send { try await $0.stopCardsOn($1, day: day) }
  }

  /// Sent, and the list read again once the server has had it.
  private func send(_ change: @escaping @MainActor (Door, Door.ClassId) async throws -> Void) {
    Task {
      try? await change(door, classId)
      try? await Task.sleep(for: .milliseconds(500))
      if doing == .nothing { await readCards() }
    }
  }
}
