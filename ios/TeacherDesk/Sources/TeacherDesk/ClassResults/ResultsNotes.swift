import SwiftUI
import TeacherKit

/// Students whose names are folded away until they are asked for: Feedback Written, or who is Complete
/// (web/Lists.tsx and CompleteResults.tsx).
struct FoldedNames: View {
  let names: Rules.NamesFolded
  @Environment(Desk.self) private var desk
  @State private var isOpen = false

  var body: some View {
    ResultsSection(title: names.title, count: names.count) {
    } aside: {
      if names.fill == nil { toggle }
    } content: {
      if let fill = names.fill {
        Track(fill: fill)
        toggle
      }
      if isOpen {
        Wrapping(across: 6, down: 6) {
          ForEach(names.students) { student in
            Button(student.name) { desk.place = .student(student.id) }
              .buttonStyle(.plain)
              .font(.system(size: Look.textSm))
              .padding(.horizontal, 10)
              .frame(height: 28)
              .background(Look.overlayHover, in: .capsule)
              .pointerStyle(.link)
          }
        }
      }
    }
  }

  @ViewBuilder private var toggle: some View {
    if !names.students.isEmpty {
      Button(isOpen ? names.hide : names.show) { isOpen.toggle() }.buttonStyle(TextButton())
    }
  }
}

/// What has been observed about the work: the newest, and the way to them all (web/Lists.tsx, Seen).
struct ObservationsSeen: View {
  let seen: Rules.Seen
  @Environment(Desk.self) private var desk

  var body: some View {
    ResultsSection(title: Rules.ClassResultsLabels.observations, count: "\(Int(seen.count))") {
    } aside: {
      Link(
        Rules.ClassResultsLabels.seeAll,
        destination: Today.at("/observations", [URLQueryItem(name: "course", value: desk.classId?.rawValue)])
      )
      .buttonStyle(TextButton())
    } content: {
      ForEach(seen.newest) { one in
        HStack(alignment: .top, spacing: 10) {
          Text(one.mark)
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(Look.text2)
            .frame(width: 20, height: 20)
            .background(Look.overlayHover, in: .rect(cornerRadius: 6))
            .accessibilityLabel(one.type)
          VStack(alignment: .leading, spacing: 1) {
            StudentName(student: one.student).fontWeight(.semibold)
            // A private note's words wait for Show, which this list has yet to get.
            Text(one.isCovered ? Rules.SharedLabels.hidden : one.text)
              .foregroundStyle(one.isCovered ? Look.text2 : Look.text)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
        .font(.system(size: Look.textSm))
      }
    }
  }
}

/// How much of a whole, in grey: it is not a level (web/Section.tsx).
struct Track: View {
  let fill: Double

  var body: some View {
    GeometryReader { room in
      Look.text3.frame(width: room.size.width * fill / 100)
    }
    .frame(height: 6)
    .background(Look.dividerMedium)
    .clipShape(.rect(cornerRadius: 3))
    .accessibilityHidden(true)
  }
}
