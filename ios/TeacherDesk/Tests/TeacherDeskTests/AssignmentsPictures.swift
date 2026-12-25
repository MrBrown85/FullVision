import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

extension GradebookPictures {
  /// Assignments by day and by night, in a usual window and in the narrowest, with one card open and one folder closed.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAssignments(_ look: NSAppearance.Name) async throws {
    for width in [1440, DeskWindow.narrowest] {
      let desk = try await PageInWindow.demoDesk(try OneMac())
      let page = PageInWindow(desk, at: .page(.assignments), look: look, size: NSSize(width: width, height: 900))
      defer { page.close() }
      let folders = try await page.workList().folders.filter { $0.isOpen && !$0.cards.isEmpty }
      try #require(folders.count > 1)
      try await page.shows(folders[0].cards[0].title)
      try await Task.sleep(for: .milliseconds(500))
      try take(page.spoken.window, "assignments-list-\(Int(width))-\(look == .aqua ? "light" : "dark")")
      try await page.shows(folders[1].cards[0].title)
      try await page.fold(folders[1].name, open: false)
      try await page.fold(folders[0].cards[0].title, open: true)
      try await Task.sleep(for: .milliseconds(500))
      try take(page.spoken.window, "assignments-\(Int(width))-\(look == .aqua ? "light" : "dark")")
    }
  }

  /// Cards marked with levels, open for the class: on a rubric, for groups, and by competency.
  @Test(.enabled(if: folder != nil), arguments: [1440, DeskWindow.narrowest])
  func takesRubricCards(_ width: CGFloat) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let page = PageInWindow(desk, at: .page(.assignments), size: NSSize(width: width, height: 900))
    defer { page.close() }
    let cards = try await page.workList().folders.flatMap(\.cards)
    for (title, name) in [
      ("Cell Microscope Lab", "rubric"), ("Light Refraction Lab", "groups"), ("Immune System Quick Check", "codes"),
    ] {
      let card = try #require(cards.first { $0.title == title })
      desk.openWork(WorkLink(classId: try #require(desk.classId), open: card.id))
      try await Task.sleep(for: .seconds(4))
      try take(page.spoken.window, "card-\(name)-\(Int(width))")
    }
  }

  /// Listen to All on a card with recordings still to grade, and its bar.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesListening(_ look: NSAppearance.Name) async throws {
    let (page, deck) = try await PageInWindow.listening(try await PageInWindow.demoDesk(try OneMac()), look: look)
    defer { page.close() }
    try await until { deck.page != nil && !page.listenBar.isEmpty }
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "assignments-listening-\(look == .aqua ? "light" : "dark")")
  }

  /// Bulk Edit, the Calendar and one student's cards, by day and by night.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAssignmentsViews(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let day = look == .aqua ? "light" : "dark"
    let page = PageInWindow(desk, at: .page(.assignments), look: look)
    defer { page.close() }
    // Words that only that view has.
    let own = [Door.AssignView.bulk: Labels.studentsSend, .calendar: Labels.today, .assess: "To Return"]
    for view in [Door.AssignView.bulk, .calendar, .assess] {
      let start = ContinuousClock.now
      try await desk.door.setAssignView(view)
      try await until { page.has(own[view] ?? "") && hasNoWheel(page) }
      print("\(view.rawValue)-\(day) shown within \(ContinuousClock.now - start)")
      try await Task.sleep(for: .seconds(1))
      try take(page.spoken.window, "assignments-\(view.rawValue)-\(day)")
      if view == .bulk {
        // The first three, as they stand on the screen.
        let boxes = page.spoken.places.filter {
          $0.key.hasPrefix("Select ") && $0.key != Rules.AssignmentsLabels.selectAll
        }
        for box in boxes.sorted(by: { $0.value.maxY > $1.value.maxY }).prefix(3) { try page.spoken.press(box.key) }
        try await Task.sleep(for: .seconds(2))
        try take(page.spoken.window, "assignments-bulk-chosen-\(day)")
      }
      if view == .calendar, let more = page.spoken.words.first(where: { $0.hasPrefix("+ ") && $0.hasSuffix(" More") }) {
        try page.spoken.press(more)
        try await Task.sleep(for: .seconds(1))
        try take(page.spoken.window, "assignments-calendar-more-\(day)")
      }
    }
    let first = try #require(try await page.workList().folders.flatMap(\.cards).first { !$0.isDraft })
    let student = try #require(try await page.block(of: first).first)
    desk.openWork(WorkLink(classId: try #require(desk.classId), open: first.id, student: student.studentId))
    let start = ContinuousClock.now
    try await until { page.has("Excused") && hasNoWheel(page) }
    print("student-\(day) shown within \(ContinuousClock.now - start)")
    try await Task.sleep(for: .seconds(1))
    try take(page.spoken.window, "assignments-student-\(day)")
  }

  private func hasNoWheel(_ page: PageInWindow) -> Bool {
    page.spoken.window.contentView?.all(NSProgressIndicator.self).isEmpty == true
  }

  /// The arrow beside + New Assessment, pressed in its middle as the pointer does, and what opens.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheWaysToAdd(_ look: NSAppearance.Name) async throws {
    let day = look == .aqua ? "light" : "dark"
    let page = PageInWindow(try await PageInWindow.demoDesk(try OneMac()), at: .page(.assignments), look: look)
    defer { page.close() }
    let window = page.spoken.window
    var arrow: NSPopUpButton? {
      window.contentView?.all(NSPopUpButton.self)
        .first { $0.accessibilityLabel() == Rules.AssignmentsLabels.waysToAdd && $0.isTransparent }
    }
    // SwiftUI gives the arrow its name once the page has been read.
    try await until { page.has("+ New Assessment") && arrow != nil }
    let box = try #require(arrow.map { $0.convert($0.bounds, to: nil) })
    try window.click(at: NSPoint(x: box.midX, y: box.midY), 1)
    try await until { window.childWindows?.contains { $0 is MenuPanel } == true }
    let panel = try #require(window.childWindows?.first { $0 is MenuPanel } as? MenuPanel)
    print("+ New Assessment's arrow opens: \(panel.board.lines.map(\.title))")
    try await Task.sleep(for: .milliseconds(500))
    try take(panel, over: window, "assignments-ways-\(day)")
  }

  /// What opens over it, each in a window of its own: the form, new and on a scored piece, the Rubric Bank, its editor,
  /// Print Rubrics and Add From Another Class.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesWhatOpensOverAssignments(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let classId = try #require(desk.classId)
    let model = AssignmentsModel(desk, classId)
    try await model.read()
    let card = try #require(model.cards.first { $0.title.contains("Light Refraction") })
    let edit = try #require(await NewAssessmentModel.open(classId, NewAssessmentModel.Asked(edit: card.id), desk))
    edit.did(.takes, true)
    try await takeOne(NewAssessmentPage(model: edit), desk, look, "form-edit", NSSize(width: 1440, height: 2050))
    try await takeOne(RubricBank(model: model), desk, look, "bank", NSSize(width: 1120, height: 700))
    let asked = Rules.BankAsked(isAll: false, search: "", open: [classId])
    let bank = try await desk.door.rules.readBankShown(classId, asked: asked, hasLoaded: false).bank
    _ = try await desk.door.rules.rubricWindowOpened(classId, id: try #require(bank.rows.first).id)
    try await takeOne(RubricWindowSheet { false }, desk, look, "editor", NSSize(width: 1100, height: 700))
    let print = PrintRubricsBox(work: PrintWork(classId: classId, assessmentId: card.id)) { _ in }
    try await takeOne(print, desk, look, "print-rubrics", NSSize(width: 860, height: 640))
  }

  /// The assessment form at the size of the web's picture: as it opens, filled in for groups who send work, scored on
  /// points, and its window of competencies.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheAssessmentForm(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let classId = try #require(desk.classId)
    let size = NSSize(width: 1440, height: 2048)
    let form = try #require(await NewAssessmentModel.open(classId, NewAssessmentModel.Asked(), desk))
    try await takeOne(NewAssessmentPage(model: form), desk, look, "form-new", size)
    let choosing = try await desk.door.rules.readFormChoosing("", ticked: [])
    let two = try #require(choosing).folders.flatMap(\.ones).prefix(2).map(\.id.rawValue)
    form.did(.title, "Density Lab")
    form.did(.competencies, two.joined(separator: ","))
    form.did(.due, "2027-02-05")
    form.did(.category, try #require(form.shown.categories.last).id)
    form.did(.takes, true)
    form.did(.way, "group")
    form.change {
      try await $0.teamDid(.deal, student: "", to: nil)
      return try await $0.readFormShown()
    }
    try await takeOne(NewAssessmentPage(model: form), desk, look, "form-filled", size, down: [0, 0.5, 1])
    try await takeOne(
      FormWindow(window: .competencies, model: form), desk, look, "form-competencies", NSSize(width: 720, height: 640))
    form.score(by: "points")
    try await takeOne(NewAssessmentPage(model: form), desk, look, "form-points", size, down: [1, 0])
    form.score(by: "rubric")
    try await takeOne(
      RubricPick(model: form, from: nil), desk, look, "form-choose-rubric", NSSize(width: 960, height: 640))
    let saved = try await desk.door.rules.readFormRubrics("", picked: nil)
    let rubric = try #require(saved.chosen)
    form.use(rubric)
    try await takeOne(NewAssessmentPage(model: form), desk, look, "form-rubric", size, down: [0.55, 1])
  }

  /// How long a card scored on a rubric takes to open for a whole class. It checks no speed.
  @Test(.enabled(if: folder != nil)) func timesARubricCard() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let page = PageInWindow(desk, at: .page(.assignments))
    defer { page.close() }
    let card = try #require(
      try await page.workList().folders.flatMap(\.cards).first { $0.title == "Cell Microscope Lab" })
    try await page.shows(card.title)
    let opened = try await ContinuousClock().measure {
      try page.spoken.press(card.title)
      try await Task.sleep(for: .milliseconds(50))
      while page.spoken.isOpen(card.title) != true { try await Task.sleep(for: .milliseconds(5)) }
      page.spoken.window.displayIfNeeded()
    }
    print("Assignments, a rubric's card for the class opened in \(opened)")
  }

  private func takeOne(
    _ view: some View, _ desk: Desk, _ look: NSAppearance.Name, _ name: String, _ size: NSSize,
    down places: [CGFloat] = [0]
  ) async throws {
    let page = PageInWindow(desk, showing: view.deskLook(), look: look, size: size)
    defer { page.close() }
    try await Task.sleep(for: .seconds(2.5))
    let day = look == .aqua ? "light" : "dark"
    for (at, place) in places.enumerated() {
      let scroll = page.spoken.window.contentView?.all(NSScrollView.self).first
      if place > 0, let scroll, let inside = scroll.documentView {
        let far = max(0, inside.frame.height - scroll.contentView.bounds.height)
        scroll.contentView.scroll(to: NSPoint(x: 0, y: inside.isFlipped ? far * place : far * (1 - place)))
        scroll.reflectScrolledClipView(scroll.contentView)
        try await Task.sleep(for: .milliseconds(400))
      }
      try take(page.spoken.window, at == 0 ? "\(name)-\(day)" : "\(name)-\(at + 1)-\(day)")
    }
  }
}
