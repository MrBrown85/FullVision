import SwiftUI
import TeacherKit

/// What to print, in four parts (features/grades-print/web/Settings.tsx). A choice the sheet doesn't take is dimmed, and keeps its place.
struct PrintSettings: View {
  @Binding var choices: Rules.PrintChoices
  let box: Rules.PrintBox

  private typealias Labels = Rules.GradesPrintLabels

  var body: some View {
    PrintPart(Labels.whatToPrint) {
      segments(Labels.sheet, box.options.sheet, $choices.sheet.word)
      picker(Labels.term, box.options.term, $choices.term).disabled(!box.takes.work)
      if choices.term == "custom", box.takes.work { dates }
      picker(Labels.assessments, box.options.work, $choices.work.word).disabled(!box.takes.work)
      if choices.work == .pick, box.takes.work { picks }
      picker(Labels.scores, box.options.scoresAs, $choices.scoresAs.word).disabled(!box.takes.scores)
    }
    PrintPart(Labels.students) {
      picker(Labels.showAs, box.options.students, $choices.students.word)
      picker(Labels.sortBy, box.options.sortBy, $choices.sortBy.word)
    }
    PrintPart(Labels.page) {
      segments(Labels.paper, box.options.paper, $choices.paper.word)
      segments(Labels.textSize, box.options.size, $choices.size.word)
    }
    PrintPart(Labels.include) {
      onOff(Labels.finalGrade, $choices.finalGrade).disabled(!box.takes.finalGrade)
      onOff(Labels.classAverageRow, $choices.average).disabled(!box.takes.scores)
      onOff(Labels.lateMarks, $choices.late).disabled(!box.takes.scores)
    }
  }

  private func picker(_ name: String, _ options: [Rules.PrintOption], _ chosen: Binding<String>) -> some View {
    PrintRow(name) { Picker(name, selection: chosen) { ForEach(options) { Text($0.name).tag($0.id) } } }
  }

  private func segments(_ name: String, _ options: [Rules.PrintOption], _ chosen: Binding<String>) -> some View {
    PrintRow(name) { Segments(name, selection: chosen) { ForEach(options) { Text($0.name).tag($0.id) } } }
  }

  private func onOff(_ name: String, _ isOn: Binding<Bool>) -> some View {
    PrintRow(name) { Toggle(name, isOn: isOn).toggleStyle(.switch) }
  }

  @ViewBuilder private var dates: some View {
    DayPicker(name: Labels.from, day: $choices.from)
    DayPicker(name: Labels.to, day: $choices.to)
    if box.hasUndated { onOff(Labels.undated, $choices.undated) }
  }

  private var picks: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space1) {
        ForEach(box.picks) { pick in
          Toggle(isOn: isPicked(pick.id)) {
            HStack {
              Text(pick.name).lineLimit(1)
              Text(pick.day).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize()
            }
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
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
    PrintRow(name) {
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
