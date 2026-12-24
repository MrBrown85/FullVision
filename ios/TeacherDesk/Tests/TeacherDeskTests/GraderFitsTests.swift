import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Nothing on the page is wider than the room it has.
extension GraderTests {
  struct Narrow: CustomTestStringConvertible {
    let (work, setUp): (String, String)
    var testDescription: String { work }
  }
  static let narrow = [
    Narrow(work: rubric, setUp: "0"), Narrow(work: points, setUp: "0"), Narrow(work: "sci8a19", setUp: "0"),
    Narrow(work: "sci8a13", setUp: "0"), Narrow(work: "made-reading", setUp: benchmark),
    Narrow(work: "sci8a18", setUp: "0"), Narrow(work: "sci8a2", setUp: "0"),
  ]

  @Test("E7: every kind of grading fits the rubric's small size and its large one beside the work", arguments: narrow)
  func fitsBesideTheWork(_ kind: Narrow) async throws {
    let page = try await GraderInWindow(mac, setUp: kind.setUp)
    defer { page.close() }
    let grader = try await page.open(0, kind.work)
    grader.work.open()
    let edge = grader.work.edge
    try await until { edge.laid != nil }
    if edge.isOver { edge.swapPlace() }
    if let card = grader.shown.cards.first { grader.comment(on: card) }
    for _ in 0..<2 {
      let was = edge.laid?.isSmall
      edge.swapSize()
      try await until { edge.laid?.isSmall != was && edge.laid?.isOver == false }
      try await page.settle()
      let left = try #require(page.sheet).frame.maxX - edge.width
      let cut = try page.cutOff(from: left, among: page.gradingWords())
      #expect(cut.isEmpty, "\(kind.work) at \(edge.width): \(cut)")
    }
  }

  @Test("L19 L20: a single-point row has its levels at the right of what it asks, and stacks beside a student's work")
  func laysOutASinglePoint() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a18")
    let card = try #require(grader.shown.cards.first)
    let (left, right) = (try #require(card.comments.first).spoken, try #require(card.comments.last).spoken)
    let place = { (name: String) in try #require(page.spoken.places[name], "\(name)") }
    let level = try #require(card.levels.first?.name)
    #expect(try place(level).minX > place(Labels.standard).maxX)
    #expect(try place(left).maxX < place(right).minX)
    grader.work.open()
    try await until { grader.work.edge.laid != nil }
    try await page.settle()
    // From the top of the screen down.
    let down = try [card.name, Labels.standard, level, left, right].map { try place($0).midY }
    #expect(down == down.sorted(by: >), "\(down)")
  }

  private static let many = """
    (() => {
      const key = 'gb-student-recordings-sci8', kept = JSON.parse(localStorage.getItem(key));
      const { rec } = kept.items.find(({ aid }) => aid === 'sci8a23');
      const first = rec.parts[0];
      rec.members = getStudents('sci8').slice(0, 12).map(s =>
        ({ id: s.id, name: `${s.firstName} ${s.lastName}`, initials: s.firstName[0] + s.lastName[0] }));
      rec.parts = Array.from({ length: 30 }, (_, i) =>
        ({ ...first, id: `made-${i}`, name: `Part Number ${i + 1}`, by: rec.members[i % 12].id }));
      localStorage.setItem(key, JSON.stringify(kept));
    })()
    """
  struct Room: CustomTestStringConvertible {
    let work: String
    let setUp: String
    let size: NSSize
    var testDescription: String { "\(work) \(setUp == "0" ? "" : "30 parts, 12 people ")at \(size)" }
  }
  static let rooms = [(1366, 640), (1536, 740), (1920, 950)].flatMap { wide, high in
    [("sci8a5", "0"), ("sci8a23", "0"), ("sci8a23", many)].map {
      Room(work: $0.0, setUp: $0.1, size: NSSize(width: wide, height: high))
    }
  }

  @Test("J20 J43: a recording fits at three sizes of window, with 30 parts and 12 people too", arguments: rooms)
  func fitsARecording(_ room: Room) async throws {
    let page = try await GraderInWindow(mac, setUp: room.setUp, width: room.size.width, height: room.size.height)
    defer { page.close() }
    let grader = try await page.open(room.work) { $0.recording?.parts.isEmpty == false }
    try await until { grader.work.listening.shown?.card != nil }
    if room.setUp != "0" { try #require(grader.work.listening.shown?.card?.parts.count == 30) }
    try await page.settle()
    let cut = try page.cutOff(from: try #require(page.sheet).frame.minX, among: nil)
    #expect(cut.isEmpty, "\(cut)")
    // Play and Comment are there with nothing scrolled.
    let sheet = try #require(page.sheet).frame
    let play = try #require(page.spoken.places[Labels.play])
    #expect(sheet.contains(play), "\(play) \(sheet)")
  }

  private static let eightStudents = """
    saveAssessments('sci8', getAssessments('sci8').map(a =>
      a.id === 'sci8a23' ? { ...a, eachStudent: getRubricById('sci8', a.rubricId).criteria.map(c => c.id) } : a))
    """

  @Test("P22: a row graded for each of eight students fits at 1280 by 900, with every one's menu in view across")
  func fitsAGroup() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.eightStudents, width: 1280, height: 900)
    defer { page.close() }
    let grader = try await page.open("sci8a23") { $0.recording?.parts.isEmpty == false }
    try #require(grader.shown.cards.first?.own?.lines.count ?? 0 >= 6)
    try await page.settle()
    let cut = try page.cutOff(from: try #require(page.sheet).frame.minX, among: nil)
    #expect(cut.isEmpty, "\(cut)")
  }

  private static let longName = """
    saveStudents('sci8', getStudents('sci8').map(s =>
      ({ ...s, firstName: s.firstName + ' Alexandrina-Wilhelmina', lastName: s.lastName + '-Featherstonehaugh' })))
    """

  @Test(
    "B24: with a long name the bars stay inside the page, at the narrowest window and wider",
    arguments: [800, 1000, 1440])
  func fitsALongName(_ wide: Int) async throws {
    let page = try await GraderInWindow(mac, setUp: Self.longName, width: CGFloat(wide))
    defer { page.close() }
    try await page.open("sci8a1") { !$0.pages.isEmpty }
    try await page.settle()
    let sheet = try #require(page.sheet).frame
    let cut = try page.cutOff(from: sheet.minX, among: nil)
    #expect(cut.isEmpty, "\(cut)")
    #expect(sheet.contains(try #require(page.spoken.places[Labels.done])))
  }

  /// A type no Mac plays, on a part whose sound is there.
  private static let unknown = """
    (() => {
      const key = 'gb-student-recordings-sci8', kept = JSON.parse(localStorage.getItem(key));
      for (const { rec } of kept.items) for (const part of rec?.parts ?? []) part.mime = 'audio/x-made';
      localStorage.setItem(key, JSON.stringify(kept));
    })()
    """

  @Test("J15: a part of a type this Mac doesn't play is converted here, and plays")
  func convertsAPart() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.unknown)
    defer { page.close() }
    let grader = try await page.open("sci8a5") { $0.recording?.parts.isEmpty == false }
    let listening = grader.work.listening
    try await until { listening.shown?.card != nil }
    listening.toggle()
    try await until { listening.at > 300 || listening.failed != "" }
    #expect(listening.failed == "" && listening.isPlaying)
  }

  @Test("G6: in a comment on writing Shift and Return start a line, Return keeps it, and an empty new one isn't kept")
  func startsALineInAComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a4") { $0.takesPins && !$0.writings.isEmpty }
    page.window.gives(try #require(page.sheet))
    let id = try #require(grader.shown.work?.writings.first?.id)
    let pins = WritingPins(grader, grader.shown.workCell, id)
    await pins.open()
    let had = pins.cards.count
    let words = {
      await pins.read()
      return pins.cards.map(\.text)
    }
    for text in ["", "ab"] {
      pins.begin(Rules.Passage(start: 0, end: 5))
      try await until { grader.work.isWriting }
      for letter in text { try page.press(String(letter)) }
      if !text.isEmpty {
        try page.press([Self.shiftReturn], with: .shift)
        try page.press("c")
        try await page.settle()
      }
      try page.press("Enter")
      try await until { !grader.work.isWriting }
      try await page.settle()
      #expect(try await words().count == had + (text.isEmpty ? 0 : 1))
    }
    #expect(try await words().contains("ab\nc"))
  }
  private static let shiftReturn = "Enter"
}

extension GraderInWindow {
  /// What is on the grading, by name.
  func gradingWords() throws -> Set<String> {
    let shown = try #require(grader).shown
    let cards = shown.cards.flatMap { [$0.name] + $0.levels.map(\.name) + $0.comments.map(\.spoken) }
    return Set(cards + shown.statuses.map(\.label) + [Rules.GraderLabels.overallComment, Rules.GraderLabels.returnOne])
  }

  /// What reaches past the sheet's right, or left of here. Nil: of everything.
  func cutOff(from left: CGFloat, among names: Set<String>?) throws -> [String] {
    let right = try #require(sheet).frame.maxX
    return spoken.places.filter { name, place in
      (names?.contains(name) ?? true) && !place.isEmpty && (place.maxX > right + 1 || place.minX < left - 1)
    }.map { "\($0.key) \($0.value)" }
  }
}
