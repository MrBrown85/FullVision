import SwiftUI
import TeacherKit

/// What to print, in four parts. A choice the sheet doesn't take is dimmed, and keeps its place.
struct PrintSettings: View {
  @Binding var choices: Rules.PrintChoices
  let box: Rules.PrintBox

  private typealias Labels = Rules.GradesPrintLabels

  var body: some View {
    ScrollView {
      // On a line of its own: beside its name it is wider than the box has room for.
      segments(Labels.sheet, box.options.sheet, $choices.sheet.word)
        .labelsHidden()
        .fixedSize()
        .padding(.top, Look.space4)
      Form {
        whatToPrint
        part(Labels.students) {
          picker(Labels.showAs, box.options.students, $choices.students.word)
          picker(Labels.sortBy, box.options.sortBy, $choices.sortBy.word)
        }
        part(Labels.page) {
          segments(Labels.paper, box.options.paper, $choices.paper.word)
          segments(Labels.textSize, box.options.size, $choices.size.word)
        }
        part(Labels.include) {
          Toggle(Labels.finalGrade, isOn: $choices.finalGrade).disabled(!box.takes.finalGrade)
          Group {
            Toggle(Labels.classAverageRow, isOn: $choices.average)
            Toggle(Labels.lateMarks, isOn: $choices.late)
          }
          .disabled(!box.takes.scores)
        }
      }
      .formStyle(.columns)
      .toggleStyle(.houseTick)
      .padding(.horizontal, Look.space6)
      .padding(.bottom, Look.space4)
      // Where the menus stand doesn't change with what is in them.
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .scrollBounceBehavior(.basedOnSize)
  }

  private var whatToPrint: some View {
    part(Labels.whatToPrint) {
      Group {
        picker(Labels.term, box.options.term, $choices.term)
        if choices.term == "custom", box.takes.work { dates }
        picker(Labels.assessments, box.options.work, $choices.work.word)
        if choices.work == .pick, box.takes.work { picks }
      }
      .disabled(!box.takes.work)
      picker(Labels.scores, box.options.scoresAs, $choices.scoresAs.word).disabled(!box.takes.scores)
    }
  }

  private func part(_ name: String, @ViewBuilder _ rows: () -> some View) -> some View {
    Section {
      rows()
    } header: {
      Text(name).font(.headline).padding(.top, 6)
    }
  }

  private func picker(_ name: String, _ options: [Rules.PrintOption], _ chosen: Binding<String>) -> some View {
    HousePicker(name, selection: chosen) { ForEach(options) { Text($0.name).tag($0.id) } }
  }

  private func segments(_ name: String, _ options: [Rules.PrintOption], _ chosen: Binding<String>) -> some View {
    Segments(name, selection: chosen) { ForEach(options) { Text($0.name).tag($0.id) } }
  }

  @ViewBuilder private var dates: some View {
    DayPicker(name: Labels.from, day: $choices.from)
    DayPicker(name: Labels.to, day: $choices.to)
    if box.hasUndated { Toggle(Labels.undated, isOn: $choices.undated) }
  }

  private var picks: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space1) {
        ForEach(box.picks) { pick in
          Toggle(isOn: isPicked(pick.id)) {
            HStack {
              Text(pick.name).lineLimit(1)
              Text(pick.day).foregroundStyle(.secondary).fixedSize()
            }
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(height: 140)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.pickAssessments)
  }

  private func isPicked(_ id: Door.AssessmentId) -> Binding<Bool> {
    Binding {
      choices.picked.contains(id)
    } set: {
      choices.picked = choices.picked.filter { $0 != id } + ($0 ? [id] : [])
    }
  }
}

/// One end of Custom Dates. Unticked, that end is open.
private struct DayPicker: View {
  private static let style = Date.ISO8601FormatStyle(timeZone: .current).year().month().day()

  let name: String
  /// YYYY-MM-DD, or '' for open.
  @Binding var day: String

  var body: some View {
    LabeledContent(name) {
      HStack {
        Toggle(name, isOn: isSet)
        // Beside a stepper, the Mac draws the date against the edge of its field.
        DatePicker(name, selection: date, displayedComponents: .date).datePickerStyle(.field).disabled(day.isEmpty)
      }
      .labelsHidden()
    }
  }

  private var isSet: Binding<Bool> {
    Binding {
      !day.isEmpty
    } set: {
      day = $0 ? Date.now.formatted(Self.style) : ""
    }
  }

  private var date: Binding<Date> {
    Binding {
      (try? Date(day, strategy: Self.style)) ?? .now
    } set: {
      day = $0.formatted(Self.style)
    }
  }
}

extension RawRepresentable<String> {
  /// A choice by its own word, as the page rules name what they offer.
  fileprivate var word: String {
    get { rawValue }
    set { self = Self(rawValue: newValue) ?? self }
  }
}
