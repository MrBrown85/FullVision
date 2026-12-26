import SwiftUI
import TeacherKit

/// The student list beside Print Reports: a name picks that student's report, and says how many sheets it takes when
/// there is something to see to (app/PrintTab.tsx, useClassList).
struct PrintList: View {
  let rows: [Door.RosterRow]
  let isSearched: Bool
  let model: PrintReportsModel

  var body: some View {
    let students = Dictionary((model.state?.students ?? []).map { ($0.id, $0) }) { first, _ in first }
    ScrollViewReader { scroll in
      List(
        rows,
        selection: Binding<Door.StudentId?> {
          model.state?.shown
        } set: {
          if let id = $0 { model.does("pickOnly", id.rawValue) }
        }
      ) { row in
        HStack(spacing: Look.space2) {
          StudentPicture(student: row.student)
          StudentLineName(row.student.name)
          Spacer(minLength: Look.space1)
          if let printed = students[row.student.id], !printed.badge.isEmpty {
            Text(printed.badge)
              .font(.system(size: Look.textXs, weight: .semibold))
              .foregroundStyle(printed.isOver ? Look.score2Text : Look.text2)
              .padding(.horizontal, 6)
              .padding(.vertical, 1)
              .background(printed.isOver ? Look.score2Bg : Look.segTrack, in: .rect(cornerRadius: 6))
              .help(printed.badgeWhy)
          } else {
            ForEach(model.grades[row.student.id] ?? row.badges, id: \.text) { LevelBadge(badge: $0) }
          }
        }
        .studentLine(isChosen: model.state?.shown == row.student.id, hasEdge: model.state?.shown == row.student.id)
      }
      .onChange(of: model.state?.shown) { if let shown = $1 { scroll.scrollTo(shown) } }
      .onChange(of: isSearched ? rows.map(\.student.id) : nil, initial: true) { model.find($1) }
    }
  }
}
