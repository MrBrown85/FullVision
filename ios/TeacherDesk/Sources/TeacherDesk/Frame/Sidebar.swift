import AppKit
import SwiftUI
import TeacherKit

/// The class, its students and the grade beside each.
struct Sidebar: View {
  /// Everything the list shows, read together so it changes together.
  struct Roster: Equatable {
    var rows: [Door.RosterRow] = []
    var order = Door.RosterOrder.lastName
    var show = Door.RosterShow.grade
    var shows: [Door.RosterShow] = []

    init() {}

    init(_ door: Door, _ classId: Door.ClassId) async throws {
      let list = try await door.readList(classId)
      (rows, order, show, shows) = (list.rows, list.order, list.show, list.shows)
    }

    func found(_ typed: String) -> [Door.RosterRow] {
      let wanted = typed.trimmingCharacters(in: .whitespaces)
      guard !wanted.isEmpty else { return rows }
      return rows.filter {
        "\($0.student.name) \($0.student.firstName) \($0.student.lastName)".localizedCaseInsensitiveContains(wanted)
      }
    }
  }

  @Environment(Desk.self) private var desk
  /// Observations, while it is on screen: a name there narrows it to that student.
  private var observations: ObservationsModel? {
    desk.place == .page(.observations) ? desk.beside.observations : nil
  }
  /// Assignments, while it is on screen: a name there shows every card for that student.
  private var assignments: AssignmentsModel? { desk.place == .page(.assignments) ? desk.beside.assignments : nil }
  @State private var roster = Roster()
  @State private var typed = ""
  /// Write Comments, while it is on screen: a name there opens that student's, and says where it stands.
  private var comments: WriteCommentsModel? { desk.reportsKept.comments }
  private var notes: [Door.StudentId: Rules.CommentNote]? { isOnComments ? comments?.notes : nil }
  /// Print Reports, while it is on screen: a name there picks that student's report.
  private var printing: PrintReportsModel? {
    desk.place == .page(.reporting) && desk.isPrintingReports ? desk.reportsKept.printing : nil
  }

  private var isOnComments: Bool { desk.place == .page(.reporting) && !desk.isPrintingReports }

  /// Those with these letters in their names, less any the page leaves out.
  private var listed: [Door.RosterRow] {
    let found = roster.found(typed)
    if let observations { return found.filter { observations.isListed($0.student.id) } }
    if let comments, notes != nil { return found.filter { comments.isListed($0.student.id) } }
    return found
  }

  private var chosen: Binding<Door.StudentId?> {
    Binding {
      switch desk.place {
      case .student(let id): id
      case .page(.bulletins): desk.lastStudent.flatMap { $0.classId == desk.classId ? $0.id : nil }
      default: isOnComments ? desk.commentOn : nil
      }
    } set: {
      if let id = $0 { open(id) }
    }
  }

  /// What a name does, as in today's app: a page that shows one student shows them, and only the others go to the Student
  /// page. The page decides, not whether its model has come: a press just before it has is no reason to leave.
  private func open(_ id: Door.StudentId) {
    switch desk.place {
    case .page(.reporting) where isOnComments: desk.commentOn = id
    case .page(.reporting): if let printing { printing.pick(id) } else { desk.reportsKept.wanted = id }
    case .page(.assignments): assignments?.pick(id)
    case .page(.observations): observations?.pick([id], isAdding: false)
    default: desk.place = .student(id)
    }
  }

  /// The name chosen already, pressed. On Assignments it goes back to the class. Print Reports may have everyone picked
  /// and be showing them, and Bulletins has whoever was open last.
  private func openAgain(_ at: Int) {
    let rows = listed
    guard rows.indices.contains(at), !desk.isWaiting else { return }
    let id = rows[at].student.id
    if let assignments {
      assignments.pressAgain(id)
    } else if printing != nil || desk.place == .page(.bulletins) {
      open(id)
    }
  }

  @ViewBuilder private var names: some View {
    let rows = listed
    if let observations {
      List(
        rows,
        selection: Binding {
          Set(observations.filters.students)
        } set: {
          let held = NSApp.currentEvent?.modifierFlags ?? []
          // ⇧ adds the one pressed or takes them off, as on the web, and not all those between.
          if held.contains(.shift), let row = NSApp.currentEvent?.pressedRow, rows.indices.contains(row) {
            var picked = Set(observations.filters.students)
            picked.formSymmetricDifference([rows[row].student.id])
            observations.pick(picked, isAdding: true)
          } else {
            observations.pick($0, isAdding: held.contains(.command) || held.contains(.shift))
          }
        }
      ) {
        StudentRow(
          row: $0, isChosen: observations.filters.students.contains($0.student.id), isBesideNotes: true,
          observed: observations.observed[$0.student.id])
      }
    } else if let assignments {
      List(
        rows,
        selection: Binding {
          assignments.student
        } set: {
          assignments.pick($0)
        }
      ) { row in
        StudentRow(row: row, isChosen: row.student.id == assignments.student)
      }
      .onChange(of: rows.map(\.student.id), initial: true) { assignments.order = $1 }
    } else if let printing {
      PrintList(rows: rows, isSearched: !typed.isEmpty, model: printing)
    } else {
      List(rows, selection: chosen) { row in
        StudentRow(row: row, isChosen: row.student.id == chosen.wrappedValue, note: notes?[row.student.id])
      }
    }
  }

  var body: some View {
    names
      .disabled(desk.isWaiting)
      .listStyle(.sidebar)
      .background { PressedAgain(pressed: openAgain) }
      .safeAreaInset(edge: .top, spacing: 0) {
        if let classId = desk.classId { top(classId) }
      }
      .task(id: desk.version) {
        guard let classId = desk.classId, let now = try? await Roster(desk.door, classId), !Task.isCancelled else {
          return
        }
        if roster != now { roster = now }
      }
      .onChange(of: desk.classId) { typed = "" }
  }

  private func top(_ classId: Door.ClassId) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ClassMenu(classId: classId).buttonSizing(.flexible)
      TextField("Search Students", text: $typed).textFieldStyle(.search)
      Group {
        HStack {
          OrderMenu(classId: classId, order: roster.order)
          Spacer()
          // Observations shows days beside each name, not a grade.
          if desk.place != .page(.observations), notes == nil {
            ShowMenu(classId: classId, show: roster.show, shows: roster.shows)
          }
        }
        .menuStyle(.button)
        .buttonStyle(.plain)
        .font(.system(size: Look.textXs))
        .foregroundStyle(Look.text2)
        if let observations, observations.overdue > 0 {
          OverdueOnly(model: observations)
        }
        if desk.place == .page(.reporting), let report = printing?.report ?? comments?.page?.report {
          GradesUntil(classId: classId, report: report)
        }
        if let comments, let notes, !notes.isEmpty { LookSwitch(model: comments, all: notes.count) }
      }
      .disabled(desk.isWaiting)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
  }
}

/// Opens another class.
struct ClassMenu: View {
  @Environment(Desk.self) private var desk
  let classId: Door.ClassId

  var body: some View {
    HousePicker(
      "Class",
      selection: Binding {
        classId
      } set: { id in
        Task { await desk.openClass(id) }
      }
    ) {
      ForEach(desk.classes) { Text($0.name).tag($0.id) }
    }
    .labelsHidden()
  }
}

extension Door.RosterRow: @retroactive Identifiable {
  public var id: Door.StudentId { student.id }
}

private struct StudentRow: View {
  let row: Door.RosterRow
  let isChosen: Bool
  /// On Write Comments, where their comment stands, in place of the grade.
  var note: Rules.CommentNote?
  /// Beside Observations, how long since they were last observed, in place of the grade.
  var isBesideNotes = false
  var observed: Rules.LastObserved?

  var body: some View {
    HStack(spacing: Look.space2) {
      StudentPicture(student: row.student)
      if row.student.flagged {
        Image(systemName: "flag.fill")
          .font(.system(size: Look.textXs))
          .foregroundStyle(Look.priority)
          .accessibilityLabel("Flagged")
      }
      VStack(alignment: .leading, spacing: 0) {
        StudentLineName(row.student.name)
        if let words = note?.words, !words.isEmpty {
          Text(words).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.score2Text)
        }
      }
      Spacer(minLength: Look.space1)
      if let note {
        if note.hasChanged {
          Circle().fill(Look.score2).frame(width: 8, height: 8).help(Rules.ReportingLabels.changedTip)
            .accessibilityLabel(Rules.ReportingLabels.changedSince)
        } else if note.isReady {
          Image(systemName: "checkmark").foregroundStyle(Look.score3)
            .accessibilityLabel(Rules.ReportingLabels.ready)
        }
      } else if isBesideNotes {
        if let observed, !observed.text.isEmpty { DaysSince(observed: observed) }
      } else {
        ForEach(row.badges, id: \.text) { LevelBadge(badge: $0) }
      }
    }
    .studentLine(isChosen: isChosen)
  }
}

private struct DaysSince: View {
  let observed: Rules.LastObserved

  var body: some View {
    Text(observed.text)
      .font(.system(size: Look.textSm, weight: observed.isOverdue ? .bold : .medium))
      .monospacedDigit()
      .foregroundStyle(observed.isOverdue ? Look.score2Text : Look.text2)
      .help(observed.tip)
      .accessibilityLabel(observed.tip)
  }
}

/// How many have not been observed for three weeks. Pressed, only they are listed.
private struct OverdueOnly: View {
  let model: ObservationsModel

  var body: some View {
    let isOn = model.isOverdueOnly
    Button {
      model.isOverdueOnly.toggle()
    } label: {
      HStack {
        Text(Rules.ObservationsLabels.notObserved).lineLimit(1)
        Spacer(minLength: Look.space2)
        Text("\(model.overdue)").monospacedDigit()
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(isOn ? Look.onMark : Look.score2Text)
      .padding(.horizontal, 10)
      .frame(minHeight: 28)
      .background(isOn ? Look.score2 : Look.score2Bg, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
  }
}

private struct OrderMenu: View {
  @Environment(Desk.self) private var desk
  let classId: Door.ClassId
  let order: Door.RosterOrder

  var body: some View {
    let chosen = Binding {
      order
    } set: { new in
      Task { try? await desk.door.setRosterOrder(classId, order: new) }
    }
    HouseMenu {
      Picker("Sort", selection: chosen) { ForEach(Door.RosterOrder.allCases, id: \.self) { Text(name($0)) } }
        .pickerStyle(.inline)
        .labelsHidden()
    } label: {
      HStack(spacing: Look.space1) {
        Image(systemName: "arrow.up.arrow.down")
        Text("Sort: \(name(order))")
        Drawing.chevronSmall
      }
      .modifier(DarkUnderPointer())
    }
    .menuKind(.bare).menuIndicator(.hidden).fixedSize()
  }

  private func name(_ order: Door.RosterOrder) -> String {
    switch order {
    case .firstName: "First Name"
    case .lastName: "Last Name"
    case .gradeLow: "Grade, Lowest First"
    case .missing: "Most Missing Work"
    case .flagged: "Flagged First"
    }
  }
}

private struct DarkUnderPointer: ViewModifier {
  @Environment(\.isMenuUnderPointer) private var isOver
  func body(content: Content) -> some View { content.foregroundStyle(isOver ? Look.text : Look.text2) }
}

/// A class graded by proficiency alone has two choices, and its button shows no word, as on the web.
private struct ShowMenu: View {
  @Environment(Desk.self) private var desk
  let classId: Door.ClassId
  let show: Door.RosterShow
  let shows: [Door.RosterShow]

  var body: some View {
    let chosen = Binding {
      show
    } set: { new in
      Task { try? await desk.door.setRosterShow(classId, show: new) }
    }
    HouseMenu {
      Picker("Grades Beside Each Name", selection: chosen) { ForEach(shows, id: \.self) { Text(name($0)) } }
        .pickerStyle(.inline)
    } label: {
      HStack(spacing: Look.space1) {
        Image(systemName: "eye")
        if hasPercent { Text(show == .percent ? "%" : name(show)) }
        Drawing.chevronSmall
      }
      .modifier(DarkUnderPointer())
    }
    .menuKind(.bare).menuIndicator(.hidden).fixedSize()
    .help("Grades beside each name: \(name(show))")
    .accessibilityLabel("Grades beside each name: \(name(show))")
  }

  private var hasPercent: Bool { shows.contains(.percent) }

  private func name(_ show: Door.RosterShow) -> String {
    switch show {
    case .grade: hasPercent ? "Grade" : "Proficiency"
    case .percent: "Percentage"
    case .both: "Both"
    case .none: "None"
    }
  }
}
