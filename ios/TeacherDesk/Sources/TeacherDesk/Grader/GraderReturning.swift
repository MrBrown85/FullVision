import SwiftUI
import TeacherKit

/// Where the grade stands with the student, and Return or Take Back.
struct GraderReturning: View {
  let returning: Rules.GraderReturning
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space3) {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: Look.space2) {
          stands
          stillSees
        }
        VStack(alignment: .trailing, spacing: 0) {
          HStack(spacing: Look.space2) { stands }
          stillSees
        }
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      // By its button, so a longer grade moves neither.
      .frame(maxWidth: .infinity, alignment: .trailing)
      if let button = returning.button {
        HStack(spacing: Look.space1) {
          Button(button.label) { [page = grader.place] in grader.give(button.action, on: page) }
            .blue(!button.isOff)
            .disabled(button.isOff)
            .help(button.tip)
          if !returning.menu.isEmpty {
            // Words, so it is as tall as the button beside it: a menu that is only a picture is shorter.
            Menu {
              menu
            } label: {
              Text(Image(systemName: "chevron.down"))
            }
            .menuIndicator(.hidden)
            .accessibilityLabel(Rules.GraderLabels.returnOne)
          }
        }
        .fixedSize()
      }
    }
    .controlSize(.large)
    .spoken(returning.words)
  }

  @ViewBuilder private var stands: some View {
    if !returning.mark.isEmpty {
      DraftMark(words: returning.mark)
    }
    if returning.button == nil, !returning.menu.isEmpty {
      Menu(returning.words) { menu }.menuStyle(.button).buttonStyle(.borderless).fixedSize()
    } else {
      Text(returning.words)
    }
  }

  @ViewBuilder private var stillSees: some View {
    if !returning.stillSees.isEmpty { Text(returning.stillSees) }
  }

  private var menu: some View {
    ForEach(returning.menu, id: \.action) { [page = grader.place] line in
      Button(line.label) { grader.give(line.action, on: page) }
    }
  }
}

/// The Gradebook's dashed line, for a grade not returned.
struct DraftMark: View {
  let words: String

  var body: some View {
    Text(words)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.text)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 1)
      .overlay {
        RoundedRectangle(cornerRadius: Look.radiusXs)
          .strokeBorder(Look.mark3, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2]))
      }
  }
}

/// Show: whose grades ‹ and › go through, how many of each there are, and Return N Graded.
struct WhoToGrade: View {
  let show: Rules.GraderShow
  let grader: Grader

  var body: some View {
    let on = show.choices.first(where: \.isOn)
    Menu(on.map { "\($0.label) \(Int($0.count))" } ?? "") {
      ForEach(show.choices, id: \.show) { choice in
        Toggle(
          choice.label,
          isOn: Binding {
            choice.isOn
          } set: { _ in
            grader.go(through: choice)
          }
        )
        .badge(Text("\(Int(choice.count))"))
        .disabled(choice.isOff)
      }
      if let waiting = show.waiting {
        Section(waiting.title) {
          ForEach(waiting.names, id: \.studentId) { one in
            Toggle(
              one.name,
              isOn: Binding {
                one.isOpen
              } set: { _ in
                grader.go(to: one.studentId)
              })
          }
        }
      }
      if let all = show.returnAll {
        Divider()
        Button(all.label) { [page = grader.place] in grader.give(.returnAll, on: page) }.help(all.tip)
      }
    }
    .fixedSize()
    .accessibilityLabel(show.spoken)
  }
}

extension View {
  /// The one blue button on the page, or a grey one.
  @ViewBuilder func blue(_ isBlue: Bool) -> some View {
    if isBlue { buttonStyle(.borderedProminent) } else { buttonStyle(.bordered) }
  }
}
