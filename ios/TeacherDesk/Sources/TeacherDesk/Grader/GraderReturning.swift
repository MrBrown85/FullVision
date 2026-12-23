import AppKit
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
          Button(button.label) { [page = grader.place] in
            // The second press of a double one would return the next student's grade, unseen.
            if !NSApp.isSecondPress { grader.give(button.action, on: page) }
          }
          .blue(!button.isOff)
          .disabled(button.isOff)
          .help(button.tip)
          if !returning.menu.isEmpty {
            Menu(Rules.GraderLabels.returnOne, systemImage: "chevron.down") { menu }
              .labelStyle(.iconOnly)
              .menuIndicator(.hidden)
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
      // The Gradebook's dashed line, for a grade not returned.
      Text(returning.mark)
        .fontWeight(.semibold)
        .foregroundStyle(Look.text)
        .padding(.horizontal, Look.space2)
        .padding(.vertical, 1)
        .overlay {
          RoundedRectangle(cornerRadius: Look.radiusXs)
            .strokeBorder(Look.mark3, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2]))
        }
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

extension NSApplication {
  /// The click being answered is the second of a double one.
  fileprivate var isSecondPress: Bool {
    guard let event = currentEvent, event.type == .leftMouseDown || event.type == .leftMouseUp else { return false }
    return event.clickCount > 1
  }
}
