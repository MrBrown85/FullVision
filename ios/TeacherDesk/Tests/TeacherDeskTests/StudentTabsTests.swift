import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Student page's tabs on the Mac: that a grade is the rules' own, that what is saved is kept, and that a private word
/// waits for Show (docs/plans/student-parity.md).
@MainActor
struct StudentTabsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let concern = "Cried at lunch today"
  private static let note = "Please do not call on me"

  // C7 E2 Q2 L5: every tab shows the grade the rules give, in each grading style.
  @Test(arguments: ["proficiency", "letter", "both"]) func eachTabShowsTheRulesGrades(_ style: String) async throws {
    let page = try await PageInWindow.student(mac, setUp: "updateCourse('sci8', { gradingSystem: '\(style)' })")
    defer { page.close() }
    let (id, rules) = (try await page.studentShown().student.id, page.desk.door.rules)
    let cid = PageInWindow.studentClass
    try await page.open(studentTab: "Overview")
    let now = try await rules.readOverviewTab(cid, studentId: id, filter: .all, competency: "", isWhole: true).overview
      .now
    try await page.shows([now.big, now.beside].filter { !$0.isEmpty }.joined(separator: ", "))
    try await page.open(studentTab: "Grades")
    let grades = try await rules.readGradesOpen(
      cid, studentId: id, by: .category, filter: .all, withClass: false, open: nil, isWhole: true
    ).tab
    try await page.shows(grades.grade.text)
    try await page.shows(grades.said)
    try await page.open(studentTab: "Competencies")
    let all = try await rules.readCompetenciesOpen(
      cid, studentId: id, sort: .map, open: [], uncovered: [], isWhole: true
    ).tab.groups.flatMap(\.rows)
    let last = try #require(all.last)
    try await page.shows([last.name, last.wording].filter { !$0.isEmpty }.joined(separator: ", "))
    // Read once: a page of 27 rows takes VoiceOver's way through it a while.
    let words = page.spoken.words
    for row in all {
      #expect(words.contains { $0.hasPrefix(row.name) && $0.contains(row.badge.text) }, "\(row.name)")
    }
  }

  // N4 T10 U6 V2 V8: a private word is on no tab until Show, and the next student's visit covers it again.
  @Test func privateWordsWaitForShow() async throws {
    let page = try await PageInWindow.student(
      mac,
      setUp: """
        (async () => {
          await Questionnaires.load('sci8');
          const line = getSections('sci8')[0].tags[0].id;
          addQuickOb('sci8', 'st1', '\(Self.concern)', [], 'concern', null, null, { competencyId: line });
          const about = Questionnaires.list('sci8').find(one => one.kind === 'about_me');
          const asked = about.questions.find(one => one.teacher_only);
          const answers = { [asked.id]: { num: null, text: '\(Self.note)', json: null } };
          const all = JSON.parse(localStorage.getItem('gb-responses-sci8') || '{}');
          all[about.id] = { st1: [{ id: 'r1', submitted_at: '2026-10-04T18:00:00Z', answers }] };
          localStorage.setItem('gb-responses-sci8', JSON.stringify(all));
        })()
        """)
    defer { page.close() }
    page.desk.place = .student(Door.StudentId(rawValue: "st1"))
    let name = try await page.studentShown().student.shortName
    for tab in ["Overview", "Competencies", "Grades", "Observations", "Learner Profile"] {
      try await page.open(studentTab: tab)
      try await Task.sleep(for: .milliseconds(300))
      #expect(!page.has(Self.concern) && !page.has(Self.note), "\(tab)")
    }
    let show = "\(Shared.show) Note About \(name)"
    try await page.shows(show)
    try page.spoken.press(show)
    try await page.shows(Self.note)
    try page.spoken.press("\(Shared.hide) Note About \(name)")
    try await until { !page.has(Self.note) }
    try page.spoken.press(show)
    try await page.shows(Self.note)
    page.desk.place = .student(Door.StudentId(rawValue: "st2"))
    try await page.studentShown()
    page.desk.place = .student(Door.StudentId(rawValue: "st1"))
    try await page.studentShown()
    try await page.shows(Labels.privateNote)
    #expect(!page.has(Self.note))
  }

  // K1 E1: Full Screen has the Overview alone, inside its window: no tags, no number, no private word.
  @Test func fullScreenHasTheOverviewAlone() async throws {
    let model = try await model()
    let shown = try #require(model.shown)
    let alone = PageInWindow(
      model.desk, showing: AloneOverview(model: model, studentId: shown.student.id) {},
      size: NSSize(width: 1600, height: 1000))
    defer { alone.close() }
    try await alone.shows(Labels.yourGradeNow)
    let place = try #require(alone.spoken.places[Labels.yourGradeNow])
    #expect(alone.spoken.window.frame.contains(place) && place.width > 50)
    let words = alone.spoken.words
    for hidden in shown.facts.map(\.text) + shown.tags.map(\.words) + [Labels.editStudent, Labels.privateNote] {
      #expect(!words.contains(hidden), "\(hidden)")
    }
  }

  // P1-P6 P11: a level set by hand needs a level and a reason, counts at once, and Clear gives the worked-out one back,
  // with Undo.
  @Test func aLevelSetByHandIsSavedAndCleared() async throws {
    let model = try await model()
    let id = try #require(model.student?.id)
    func inside(_ at: Door.CompetencyId? = nil) async throws -> (Rules.CompetencyRow, Rules.OpenCompetency) {
      let open = try await model.desk.door.rules.readCompetenciesOpen(
        model.classId, studentId: id, sort: .map, open: at.map { [$0] } ?? [], uncovered: [], isWhole: true)
      let rows = open.tab.groups.flatMap(\.rows)
      guard let at else { return try await inside(try #require(rows.first(where: \.canOpen)).id) }
      return (try #require(rows.first { $0.id == at }), try #require(open.inside.first))
    }
    let (row, was) = try await inside()
    model.openSetting(was)
    await model.saveLevel()
    #expect(model.visit.setting?.problem == .level)
    model.visit.setting?.level = 1
    await model.saveLevel()
    #expect(model.visit.setting?.problem == .reason)
    model.visit.setting?.reason = "Showed it in class"
    await model.saveLevel()
    #expect(model.visit.setting == nil)
    let (set, now) = try await inside(row.id)
    #expect(set.isOverridden && set.badge.level == 1 && now.byHand.set?.reason == "Showed it in class")
    await model.clearLevel(row.id)
    #expect(try await inside(row.id).0.badge == row.badge)
    model.takeBack()
    try await until { try await inside(row.id).0.badge == set.badge }
  }

  // W5-W8 X7 X8: a goal, a reflection and a self-assessment are kept, and a goal taken off can come back.
  @Test func whatIsWrittenOnTheProfileIsKept() async throws {
    let model = try await model()
    let id = try #require(model.student?.id)
    let sent = Door.SentLoads(work: .here, feedback: .here, answers: .here)
    func tab() async throws -> Rules.ProfileTab {
      try await model.desk.door.rules.readProfileTab(
        model.classId, studentId: id,
        asked: .init(shortName: model.name, term: nil, filter: .all, isNoteShown: false, sent: sent))
    }
    let first = try #require(try await tab().goals.rest.first).id
    func card() async throws -> Rules.GoalCard? { try await tab().goals.set.first { $0.id == first } }
    await model.saveGoal(first, "Use evidence")
    #expect(try await card()?.goal == "Use evidence")
    await model.saveGoal(first, " ")
    #expect(try await card() == nil && model.told?.words == Labels.goalRemoved)
    model.takeBack()
    try await until { try await card()?.goal == "Use evidence" }
    // One taken off is gone from what is kept once the app has quit with its message still up.
    func stored() async throws -> String? {
      try await model.desk.door.engine.call(
        "getGoals('\(model.classId.rawValue)')['\(id.rawValue)']?.['\(first.rawValue)'] || ''")
    }
    #expect(try await stored() == "\"Use evidence\"")
    await model.saveGoal(first, " ")
    await model.desk.quit()
    #expect(try await stored() == "\"\"")
    await model.saveGoal(first, "Use evidence")
    await model.saveReflection(first, WordsTyped(text: "I read it twice", confidence: 2))
    let said = try await card()
    #expect(said?.words == "I read it twice" && said?.confidence == 2)
    let core = try #require(try await tab().core.rows.first { !$0.canClear })
    var entered = core.start
    (entered.step, entered.words) = (3, "I helped my group")
    model.visit.selfTyped = SelfTyped(core: core.id, start: core.start, said: entered)
    await model.saveSelf(core.id, term: nil, entered)
    func answer() async throws -> Rules.CoreSelfRow? { try await tab().core.rows.first { $0.id == core.id } }
    #expect(try await answer()?.answers.last?.words == "I helped my group")
    model.visit.selfTyped = SelfTyped(core: core.id, start: entered, said: entered)
    await model.saveSelf(core.id, term: nil, nil)
    #expect(try await answer()?.answers == core.answers)
  }

  // Z4-Z7: a blank first name is refused, a save changes the student, and Undo brings back what was typed.
  @Test func editStudentSavesOrBringsBackWhatWasTyped() async throws {
    let page = try await PageInWindow.student(mac)
    defer { page.close() }
    let id = try await page.studentShown().student.id
    try page.spoken.press(Labels.editStudent)
    try await page.shows(Labels.designationsHint)
    try page.spoken.press(Shared.cancel)
    try await until { page.spoken.front == page.spoken.window }
    let model = try await model(page.desk, id)
    model.edit()
    try await until { model.editing != nil }
    let edited = try #require(model.editing)
    edited.typed.firstName = " "
    await edited.save(model.classId, page.desk)
    #expect(edited.problem == .blankFirstName && !edited.isDone)
    edited.typed.firstName = "Zed"
    edited.typed.preferred = ""
    model.editing = nil
    model.edited(edited)
    model.takeBack()
    #expect(model.editing === edited && edited.typed.firstName == "Zed")
    await edited.save(model.classId, page.desk)
    #expect(edited.isDone)
    try await page.shows("Zed")
  }

  // AA1 AB1 AB2 AB5: the student's own page, with only what was returned. A press on Hand In changes nothing kept.
  @Test func viewAsStudentShowsTheirPageAndSavesNothing() async throws {
    // Demo Mode writes its sample bulletins, and who has seen them, the first time they are read: here before the first
    // look, which is before the preview opens, so nothing may change from then on.
    let model = try await model(try await PageInWindow.demoDesk(mac, setUp: "seedDemoBulletins()"))
    let store = model.desk.store
    // Without the time this copy of the app last said it is the one that saves, which moves by itself.
    func kept() -> [String: String] { store.all(startingWith: "").filter { $0.key != "fv-sync-owner-v1" } }
    let before = kept()
    #expect(before["gb-bulletins-sci8"] != nil)
    model.preview()
    let preview = try #require(model.previewing)
    await preview.open()
    #expect(preview.phase == .open)
    func says() async throws -> String {
      try await preview.view.evaluateJavaScript("document.body.textContent") as? String ?? ""
    }
    // Read from its parts: with no window to be laid out in, a web view has no text to show.
    let first = try #require(model.student?.shortName)
    let title = try await says()
    #expect(title.contains("Previewing as \(first)"), "\(title.prefix(200))")
    #expect(try await !says().contains("Loading this class"))
    _ = try await preview.view.evaluateJavaScript(
      "[...document.querySelectorAll('.ps-screen button')].find(one => /Hand In/.test(one.textContent))?.click(); 0")
    try await Task.sleep(for: .milliseconds(300))
    #expect(kept() == before)
    _ = try await preview.view.evaluateJavaScript("document.querySelector('[data-ps-close]').click(); 0")
    try await until { preview.isDone }
  }

  /// The page's own model, on the first student or `id`, with no window.
  private func model(_ on: Desk? = nil, _ id: Door.StudentId? = nil) async throws -> StudentModel {
    let desk = if let on { on } else { try await PageInWindow.demoDesk(mac) }
    let first = try await PageInWindow.students(desk)[0].id
    let model = StudentModel(desk, PageInWindow.studentClass)
    desk.place = .student(id ?? first)
    try await model.read(.init(student: id ?? first, tab: "", version: 0))
    return model
  }
}
