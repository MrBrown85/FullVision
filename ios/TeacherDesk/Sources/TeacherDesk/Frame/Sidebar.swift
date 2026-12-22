import SwiftUI
import TeacherKit

/// The class, its students and the grade beside each.
struct Sidebar: View {
  /// Everything the list shows, read together so it changes together.
  struct Roster: Equatable {
    struct Row: Equatable, Identifiable {
      let student: Door.Student
      let badges: [Door.RosterBadge]
      var id: Door.StudentId { student.id }
    }
    var rows: [Row] = []
    var order = Door.RosterOrder.lastName
    var show = Door.RosterShow.grade
    var shows: [Door.RosterShow] = []

    init() {}

    init(_ door: Door, _ classId: Door.ClassId) async throws {
      order = try await door.readRosterOrder(classId)
      show = try await door.readRosterShow(classId)
      shows = try await door.readRosterShows(classId)
      for student in try await door.readRoster(classId) {
        rows.append(Row(student: student, badges: try await door.readRosterBadges(classId, studentId: student.id)))
      }
    }

    func found(_ typed: String) -> [Row] {
      let wanted = typed.trimmingCharacters(in: .whitespaces)
      guard !wanted.isEmpty else { return rows }
      return rows.filter {
        "\($0.student.name) \($0.student.firstName) \($0.student.lastName)".localizedCaseInsensitiveContains(wanted)
      }
    }
  }

  @Environment(Desk.self) private var desk
  @State private var roster = Roster()
  @State private var typed = ""

  private var chosen: Binding<Door.StudentId?> {
    Binding {
      if case .student(let id) = desk.place { id } else { nil }
    } set: { id in
      if let id { desk.place = .student(id) }
    }
  }

  var body: some View {
    List(roster.found(typed), selection: chosen) { StudentRow(row: $0) }
      .listStyle(.sidebar)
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
      Picker(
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
      .buttonSizing(.flexible)
      TextField("Search Students", text: $typed).textFieldStyle(.roundedBorder)
      HStack {
        OrderMenu(classId: classId, order: roster.order)
        Spacer()
        ShowMenu(classId: classId, show: roster.show, shows: roster.shows)
      }
      .menuStyle(.button)
      .buttonStyle(.plain)
      .font(.system(size: Look.textXs))
      .foregroundStyle(Look.text2)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
  }
}

private struct StudentRow: View {
  let row: Sidebar.Roster.Row

  var body: some View {
    HStack(spacing: Look.space2) {
      StudentPicture(student: row.student)
      if row.student.flagged {
        Image(systemName: "flag.fill")
          .font(.system(size: Look.textXs))
          .foregroundStyle(Look.priority)
          .accessibilityLabel("Flagged")
      }
      Text(row.student.name).font(.system(size: Look.textBase, weight: .medium)).lineLimit(1)
      Spacer(minLength: Look.space1)
      ForEach(row.badges, id: \.text) { LevelBadge(badge: $0) }
    }
    .padding(.vertical, 2)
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
    Menu {
      Picker("Sort", selection: chosen) { ForEach(Door.RosterOrder.allCases, id: \.self) { Text(name($0)) } }
        .pickerStyle(.inline)
        .labelsHidden()
    } label: {
      HStack(spacing: Look.space1) {
        Image(systemName: "arrow.up.arrow.down")
        Text("Sort: \(name(order))")
        Image(systemName: "chevron.down").imageScale(.small)
      }
    }
    .fixedSize()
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
    Menu {
      Picker("Grades Beside Each Name", selection: chosen) { ForEach(shows, id: \.self) { Text(name($0)) } }
        .pickerStyle(.inline)
    } label: {
      HStack(spacing: Look.space1) {
        Image(systemName: "eye")
        if hasPercent { Text(show == .percent ? "%" : name(show)) }
        Image(systemName: "chevron.down").imageScale(.small)
      }
    }
    .fixedSize()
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
