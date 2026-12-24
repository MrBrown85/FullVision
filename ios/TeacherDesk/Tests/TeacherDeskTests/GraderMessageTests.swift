import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Where the Grader says what was done, with its Undo.
extension GraderTests {
  nonisolated static let messageWorks = [("rubric", "sci8a3"), ("points", "sci8q12"), ("benchmark", "made-reading")]

  @Test("The message covers no box a teacher types in, nor Return", arguments: messageWorks)
  func saysItClearOfTheBoxes(_ kind: String, _ work: String) async throws {
    let page = try await GraderInWindow(mac, setUp: Self.benchmark, width: 800, height: 600)
    defer { page.close() }
    let grader = try await page.open(0, work)
    try await page.tell(with: grader)
    let sheet = try #require(page.sheet)
    let message = try #require(page.message)
    let boxes = try #require(sheet.contentView).all(NSTextField.self).filter(\.isEditable).map {
      sheet.convertToScreen($0.convert($0.bounds, to: nil))
    }
    #expect(boxes.count >= 2)
    for box in boxes { #expect(!box.intersects(message), "\(kind): \(box) \(message)") }
    let button = page.returning
    #expect((button == nil) == (kind == "benchmark") && button?.intersects(message) != true, "\(page.seen)")
  }

  enum Under: CaseIterable { case levelsAtTop, levelsAtBottom, boxAtTop }

  @Test(
    "On a long rubric scrolled down, the message covers neither the levels just pressed nor the box being typed in",
    arguments: Under.allCases)
  func saysItClearOfTheLevels(_ under: Under) async throws {
    let page = try await GraderInWindow(mac, setUp: Self.longRubric, width: 800, height: 600)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = try await page.chosen(3, with: grader)
    let box = Grader.Box.row(card.rowId, .comment)
    if under == .boxAtTop {
      grader.comment(on: card)
      try await until { grader.focus == .box(box) && grader.editor != nil }
    }
    let part = under == .boxAtTop ? { page.typingBox } : { page.levels(3) }
    try await page.scroll(part, to: under == .levelsAtBottom ? .bottom : .top)
    if under == .boxAtTop {
      try await page.say(with: grader)
    } else {
      grader.pick(try #require(card.levels.first { $0.isChosen }).key, on: card.rowId, for: grader.shown.cell)
    }
    try await until { page.message != nil || grader.told == nil && grader.stepping == 0 && grader.changing == 0 }
    #expect(page.message != nil, "\(String(describing: grader.told)) \(page.spoken.words.prefix(30))")
    try await page.settle()
    try page.expectClear(of: part)
  }

  @Test("The message stays as the page scrolls, and goes to the other place once the teacher types in a box under it")
  func staysUntilTypedUnder() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.longRubric, width: 800, height: 600)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = try await page.chosen(3, with: grader)
    grader.comment(on: card)
    let part = { page.typingBox }
    try await until { grader.focus == .box(.row(card.rowId, .comment)) && grader.editor != nil }
    try await page.scroll(part, to: .middle)
    try await page.say(with: grader)
    let first = try #require(page.message)
    // Under it, whichever end of the page it is at.
    let isHigh = first.midY > (try #require(part())).midY
    try await page.scroll(part, to: isHigh ? .top : .bottom)
    #expect(page.message == first)
    #expect(page.typingBox?.intersects(first) == true, "\(isHigh) \(String(describing: page.typingBox)) \(first)")
    try page.press("a")
    try await until { page.message != first }
    try await page.settle()
    try page.expectClear(of: part)
  }

  /// The research rubric with every criterion twice.
  static let longRubric = """
    saveRubrics('sci8', getRubrics('sci8').map(r => r.id === 'rub_sci8_research'
      ? { ...r, criteria: [...r.criteria, ...r.criteria.map(c => ({ ...c, id: c.id + '-2', name: c.name + ' 2' }))] }
      : r))
    """
}

extension GraderInWindow {
  enum Height { case top, middle, bottom }

  /// Scrolls the grading until this is at the top of the view, or its middle or bottom.
  func scroll(_ part: () -> NSRect?, to height: Height) async throws {
    let scroll = try #require(sheet?.contentView?.all(NSScrollView.self).first { $0.documentView != nil })
    let view = try #require(sheet).convertToScreen(scroll.convert(scroll.bounds, to: nil))
    let place = try #require(part())
    let goal =
      switch height {
      case .top: view.maxY - 12
      case .middle: view.midY
      case .bottom: view.minY + place.height + 12
      }
    scroll.documentView?.scroll(NSPoint(x: 0, y: scroll.contentView.bounds.minY + goal - place.maxY))
    try await settle()
  }

  /// The levels of a criterion, by its place in the rubric.
  func levels(_ at: Int) -> NSRect? {
    guard let card = grader?.shown.cards[at] else { return nil }
    return spoken.places(of: card.barLabel).dropFirst(at).first
  }

  /// The box being typed in.
  var typingBox: NSRect? {
    guard let field = grader?.editor?.delegate as? NSTextField else { return nil }
    return field.window?.convertToScreen(field.convert(field.bounds, to: nil))
  }

  /// A criterion with a level chosen and the keyboard on it.
  func chosen(_ at: Int, with grader: Grader) async throws -> Rules.GraderCard {
    let card = try #require(grader.shown.cards.dropFirst(at).first)
    let isChosen = { grader.shown.cards[at].levels.contains(where: \.isChosen) }
    if isChosen() { grader.focus = .card(card.rowId) } else { grader.pick(3, on: card.rowId, for: grader.shown.cell) }
    try await until { isChosen() }
    // The page scrolls to the card.
    try await Task.sleep(for: .milliseconds(400))
    return grader.shown.cards[at]
  }

  /// The message is over neither this, the Overall Comment nor Return.
  func expectClear(of part: () -> NSRect?, sourceLocation: SourceLocation = #_sourceLocation) throws {
    let (places, message) = (spoken.places, try #require(message))
    for place in [part(), places[Rules.GraderLabels.overallComment], returning] {
      let place = try #require(place, "\(seen)", sourceLocation: sourceLocation)
      #expect(!place.intersects(message), "\(place) \(message)", sourceLocation: sourceLocation)
    }
  }

  /// The message a cleared level gives, on any kind of work: on a rubric, with a comment open on its last row.
  func tell(with grader: Grader) async throws {
    if let last = grader.shown.cards.last, last.isCommentClosed {
      grader.comment(on: last)
      try await until { grader.focus == .box(.row(last.rowId, .comment)) && grader.editor != nil }
    }
    try await say(with: grader)
  }

  /// TEMPORARY: what there is.
  var seen: String {
    let menus = (sheet?.contentView?.all(NSPopUpButton.self) ?? []).map {
      "\($0.menu?.lines ?? []) \($0.title) \($0.accessibilityLabel() ?? "-")"
    }
    return
      "RETURNING \(String(describing: grader?.shown.returning)) MENUS \(menus) PLACES \(spoken.places.keys.filter { $0.contains("eturn") }) "
  }

  /// Where Return is, or the menu that says Returned in its place once the grade has gone.
  var returning: NSRect? {
    if let place = spoken.places[Rules.GraderLabels.returnOne] { return place }
    guard let menu = menuButton(with: Rules.GraderLabels.takeBack) else { return nil }
    return menu.window?.convertToScreen(menu.convert(menu.bounds, to: nil))
  }

  /// The message by itself.
  func say(with grader: Grader) async throws {
    // One that can still be taken back: the Grader puts a message with any other away.
    let other = try at(20, GraderTests.rubric).cell
    _ = try await desk.door.rules.commentLeft(other, text: "Made")
    let change = try #require(try await desk.door.lastChange(other.classId))
    grader.told = Rules.GraderTold(
      words: Rules.GraderLabels.scoreCleared, lasts: 6000, change: change)
    try await settle()
    try await until { message != nil }
  }

  /// The message, edges and all.
  var message: NSRect? {
    let places = spoken.places
    guard let words = places[Rules.GraderLabels.scoreCleared], let undo = places[Shared.undo] else { return nil }
    return words.union(undo).insetBy(dx: -20, dy: -10)
  }
}
