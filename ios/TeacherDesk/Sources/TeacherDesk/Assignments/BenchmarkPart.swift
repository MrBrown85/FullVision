import SwiftUI
import TeacherKit

/// A reading benchmark's card: one window of the year, a row for each student, worked out as the numbers go in
/// (web/grading/Readings.tsx).
struct BenchmarkPart: View {
  let table: Rules.BenchmarkTable
  let id: Door.AssessmentId
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard

  private static let heads = [
    "Words Correct", "Errors", "Accuracy", "ORF Level", "Correct", "Incorrect", "Adjusted", "Maze Level",
  ]
  private static let spoken: [Door.ReadingField: String] = [
    .orfWrc: "Words correct", .orfErrors: "Errors", .mazeCorrect: "Maze correct", .mazeIncorrect: "Maze incorrect",
  ]

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        Picker(
          "Benchmark window",
          selection: Binding {
            table.window
          } set: { window in
            Task { try? await model.desk.door.pickWindow(id, window: window) }
          }
        ) { ForEach(table.windows, id: \.key) { Text($0.name).tag($0.key) } }
        .pickerStyle(.segmented).labelsHidden().fixedSize()
        Text(table.tested).bold()
        Text("Doesn’t count toward grades").foregroundStyle(Look.text2)
      }
      ForEach(table.tallies, id: \.name) { tally in
        HStack(spacing: Look.space3) {
          Text(tally.name).bold().frame(width: 40, alignment: .leading)
          ForEach(tally.counts, id: \.name) { count in
            HStack(spacing: Look.space1) {
              chip(count.name, count.level)
              Text("\(Int(count.count))").bold()
            }
          }
        }
      }
      Text(table.cuts).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      ScrollView(.horizontal) { grid }
    }
    .font(.system(size: Look.textSm))
    .task { try? await model.desk.door.lookForReadings(model.classId) }
  }

  private var grid: some View {
    Grid(alignment: .leading, horizontalSpacing: Look.space3, verticalSpacing: Look.space1) {
      GridRow {
        Text("Student")
        ForEach(Self.heads, id: \.self) { Text($0).fixedSize() }
        Text("Status")
      }
      .fontWeight(.semibold)
      Divider()
      ForEach(table.rows, id: \.studentId) { row in
        GridRow {
          Text(row.name).fixedSize()
          ForEach(Array(row.figures.enumerated()), id: \.offset) { _, figure in cell(figure, row) }
          StatusSwitch(
            cell: model.cell(id, row.studentId), status: row.status, label: "Status for \(row.name)", model: model,
            statuses: [.excused, .missing])
        }
        .opacity(row.isLocked ? 0.6 : 1)
      }
    }
  }

  @ViewBuilder private func cell(_ figure: Rules.BenchmarkFigure, _ row: Rules.BenchmarkRow) -> some View {
    if let field = figure.field {
      let box = CardBox(cell: model.cell(id, row.studentId), what: .number(table.window, field))
      TextField(
        "\(Self.spoken[field] ?? ""), \(row.name)",
        text: Binding {
          model.boxes.text(in: box, saved: figure.text)
        } set: {
          model.boxes.type($0, in: box, saved: figure.text)
        }
      )
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .frame(width: 56)
      .modifier(TakesKeyboard(place: .box(box), at: at, keys: keys))
      .disabled(row.isLocked)
      .onSubmit { model.boxes.leave(box) }
      .onExitCommand { model.boxes.putBack(box) }
    } else if figure.level > 0 {
      chip(figure.text, figure.level)
    } else {
      Text(figure.text).monospacedDigit()
    }
  }

  private func chip(_ words: String, _ level: Double) -> some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(Look.markWords(level))
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(Look.markSoft(level), in: .rect(cornerRadius: Look.radiusXs))
      .fixedSize()
  }
}
