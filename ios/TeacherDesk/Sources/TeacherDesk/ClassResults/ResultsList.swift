import SwiftUI
import TeacherKit

/// Students to follow up with, one under another, each with their score. A name opens their page (web/Lists.tsx).
struct ResultsList: View {
  let list: Rules.StudentsListed
  /// Puts away the students picked in a chart. Nil on a list that is always there.
  let clear: (() -> Void)?
  let mark: (Rules.TitleAction) -> Void
  let observe: ([Door.StudentId]) -> Void
  @Environment(Desk.self) private var desk
  /// "Record an Observation for These 6".
  @State private var observeName = ""
  @State private var showsAll = false

  var body: some View {
    let students = showsAll ? list.students[...] : list.students.prefix(Int(list.first))
    ResultsSection(title: list.title, count: "\(list.students.count)") {
    } aside: {
      if let clear { Button(Rules.ClassResultsLabels.clear, action: clear).buttonStyle(TextButton()) }
    } content: {
      VStack(spacing: 0) {
        ForEach(students, id: \.student.id) { one in
          line(one)
          if one.student.id != students.last?.student.id { Look.dividerSubtle.frame(height: 1) }
        }
      }
      if students.count < list.students.count {
        Button(list.showAll) { showsAll = true }.buttonStyle(TextButton()).padding(.vertical, 6)
      }
      if list.hasMarking {
        HStack(spacing: Look.space2) {
          Button(Rules.ClassResultsLabels.markMissing) { mark(.missing) }
          Button(Rules.ClassResultsLabels.markExcused) { mark(.excused) }
        }
        .controlSize(.large)
      }
      if !observeName.isEmpty {
        Button(observeName) { observe(list.students.map(\.student.id)) }.controlSize(.large)
      }
    }
    .task(id: list) { observeName = await nameToObserve() ?? "" }
  }

  /// Empty under those with nothing handed in to have been seen, as on the web (web/Lists.tsx, web/CompleteResults.tsx).
  private func nameToObserve() async -> String? {
    switch list.key {
    case "missing", "unmarked", "gone": nil
    case "incomplete": Rules.ObservationsLabels.record
    default: try? await desk.door.rules.observeName(Double(list.students.count))
    }
  }

  private func line(_ one: Rules.StudentListed) -> some View {
    HStack(spacing: 10) {
      StudentName(student: one.student)
      ForEach(one.student.designations, id: \.code) { tag in
        Text(tag.code)
          .font(.system(size: Look.text2xs, weight: .bold))
          .foregroundStyle(Look.text2)
          .padding(.horizontal, Look.space1)
          .background(Look.overlayHover, in: .rect(cornerRadius: Look.radiusXs))
          .help(tag.words)
          .accessibilityLabel(tag.words)
      }
      Spacer(minLength: 0)
      if let move = one.move {
        HStack(spacing: 6) {
          Text(move.from.name).foregroundStyle(Look.markWords(move.from.level))
          Image(systemName: "arrow.right").imageScale(.small).foregroundStyle(Look.text2)
          Text(move.to.name).foregroundStyle(Look.markWords(move.to.level))
        }
        .font(.system(size: Look.textSm, weight: .semibold))
        .fixedSize()
      }
      switch one.status {
      case .missing: StatusMark(mark: Shared.missingMark).accessibilityLabel(Shared.missing)
      case .excused: StatusMark(mark: Shared.excusedMark).accessibilityLabel(Shared.excused)
      case nil:
        if !one.score.isEmpty {
          Text(one.score).fontWeight(.bold).fixedSize().foregroundStyle(Look.markWords(one.level))
        }
      }
      if !one.levelName.isEmpty {
        HStack(spacing: 6) {
          LevelDot(level: one.level)
          Text(one.levelName).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
          Spacer(minLength: 0)
        }
        .frame(width: 92)
      }
    }
    .frame(minHeight: 34)
  }
}

/// A student's name, which opens their page.
struct StudentName: View {
  let student: Door.Student
  @Environment(Desk.self) private var desk

  var body: some View {
    Button(student.name) { desk.place = .student(student.id) }.buttonStyle(NameButton()).lineLimit(1)
  }
}

/// A name that opens a page: underlined, as a link in a sentence is.
struct NameButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .underline(color: Look.dividerStrong)
      .opacity(configuration.isPressed ? 0.6 : 1)
      .contentShape(.rect)
      .pointerStyle(.link)
  }
}
