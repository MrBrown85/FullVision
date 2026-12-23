import SwiftUI
import TeacherKit

/// Students to follow up with, one under another, each with their score. A name opens their page (web/Lists.tsx).
struct ResultsList: View {
  let list: Rules.StudentsListed
  /// Puts away the students picked in a chart. Nil on a list that is always there.
  let clear: (() -> Void)?
  @Environment(Desk.self) private var desk
  @State private var showsAll = false

  var body: some View {
    let students = showsAll ? list.students[...] : list.students.prefix(Int(list.first))
    ResultsSection(title: list.title, count: list.students.count) {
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
    }
  }

  private func line(_ one: Rules.StudentListed) -> some View {
    HStack(spacing: 10) {
      Button {
        desk.place = .student(one.student.id)
      } label: {
        Text(one.student.name).underline(color: Look.dividerStrong).lineLimit(1)
      }
      .buttonStyle(.plain)
      .pointerStyle(.link)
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
      if one.isMissing {
        StatusMark(mark: Shared.missingMark).accessibilityLabel(Shared.missing)
      } else if !one.score.isEmpty {
        Text(one.score).fontWeight(.bold).fixedSize().foregroundStyle(Look.markWords(one.level))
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
