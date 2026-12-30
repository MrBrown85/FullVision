import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels
private typealias Import = Rules.ClassSettingsImportLabels

/// Rows about a student the teacher has to name: the same name with a different number, and one who was withdrawn
/// (web/ImportWho.tsx).
struct ImportWho: View {
  let model: ImportReviewModel
  let shown: Rules.ImportNow

  var body: some View {
    if !shown.asked.isEmpty {
      ImportGroup(title: Import.sameName, count: shown.asked.count) {
        ForEach(shown.asked, id: \.line) { ImportAsk(model: model, row: $0) }
      }
    }
    if !shown.returning.isEmpty {
      ImportGroup(title: Labels.withdrawn, count: shown.returning.count, note: Labels.withdrawnHelp) {
        ForEach(shown.returning, id: \.key) { line in
          HStack(spacing: Look.space3) {
            Text(line.name).bold()
            Text("\(line.number) \(line.was)").foregroundStyle(Look.text2)
            Spacer(minLength: 0)
            ImportTickBox(model: model, key: line.key, isOn: line.isOn, spoken: "\(Labels.reenrol) \(line.name)") {
              Text(Labels.reenrol)
            }
          }
        }
      }
    }
  }
}

/// One row to answer: Same Student or New Student.
private struct ImportAsk: View {
  let model: ImportReviewModel
  let row: Rules.ImportAskedRow

  var body: some View {
    HStack(spacing: Look.space3) {
      Text(row.name).bold()
      Text(row.says).foregroundStyle(Look.text2)
      Spacer(minLength: 0)
      Segments(
        row.name,
        selection: Binding {
          row.answer
        } set: {
          if let answer = $0 { model.answer(row.line, answer) }
        }
      ) {
        Text(Import.sameStudent).tag(Rules.RowAnswer?.some(.same))
        Text(Import.newStudent).tag(Rules.RowAnswer?.some(.new))
      }
      .labelsHidden()
      .fixedSize()
    }
  }
}

/// What the file changes in a class with students, in groups. Each can be unticked (web/ImportGroups.tsx).
struct ImportGroups: View {
  let model: ImportReviewModel
  let shown: Rules.ImportNow

  var body: some View {
    if !shown.added.isEmpty || !shown.maybeNew.isEmpty {
      ImportGroup(title: Import.newHere, count: Int(shown.newCount)) {
        ForEach(shown.maybeNew, id: \.line) { ImportAsk(model: model, row: $0) }
        ForEach(shown.added, id: \.key) { each in
          ImportTickBox(model: model, key: each.key, isOn: each.isOn, spoken: each.name) {
            person(each.name, each.number)
          }
        }
      }
    }
    group(Import.nameChanged, shown.renamed, note: Import.sameNumber) { line in
      HStack(spacing: Look.space2) {
        Text(line.was).strikethrough().foregroundStyle(Look.text2)
        person(line.name, line.number)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(line.was), \(line.name)")
    }
    group(Import.updated, shown.updated, note: Import.neverClears) { line in
      VStack(alignment: .leading, spacing: 2) {
        Text(line.name).bold()
        ForEach(line.details, id: \.name) { detail in
          if detail.from.isEmpty {
            Text("\(detail.name) \(detail.to)")
          } else {
            Text("\(detail.name) \(Text(detail.from).strikethrough()) → \(detail.to)")
          }
        }
        .foregroundStyle(Look.text2)
      }
    }
    group(Import.notInFile, shown.missing, note: Import.leftStay) { line in
      HStack(spacing: Look.space3) {
        person(line.name, line.number)
        // What its tick does.
        Text(Import.withdrawThem).foregroundStyle(Look.text2)
      }
    }
    if !shown.same.isEmpty { ImportGroup(title: Import.upToDate) { Text(shown.same) } }
  }

  @ViewBuilder private func group(
    _ title: String, _ lines: [Rules.ImportLine], note: String,
    @ViewBuilder draw: @escaping (Rules.ImportLine) -> some View
  ) -> some View {
    if !lines.isEmpty {
      ImportGroup(title: title, count: lines.count, note: note) {
        ForEach(lines, id: \.key) { line in
          ImportTickBox(model: model, key: line.key, isOn: line.isOn, spoken: line.name) { draw(line) }
        }
      }
    }
  }

  private func person(_ name: String, _ number: String) -> some View {
    Text("\(Text(name).bold())  \(Text(number).foregroundStyle(Look.text2))")
  }
}

/// The students a first list adds, ten of them until all are asked for (web/ImportList.tsx).
struct ImportNewList: View {
  let model: ImportReviewModel
  let shown: Rules.ImportNow
  @State private var isAll = false

  private static let first = 10
  private static let pronouns = ["he/him", "she/her", "they/them"]

  var body: some View {
    let (added, areOn) = (shown.added, shown.added.allSatisfy(\.isOn))
    VStack(alignment: .leading, spacing: Look.space2) {
      Grid(alignment: .leading, horizontalSpacing: Look.space4, verticalSpacing: 6) {
        GridRow {
          Toggle(
            Import.all,
            isOn: Binding {
              areOn
            } set: { isOn in
              model.tick(added.map(\.key), isOn)
            }
          )
          .labelsHidden()
          .toggleStyle(.houseTick)
          .accessibilityLabel(Import.all)
          ForEach([Import.lastName, Import.firstName] + shown.listColumns.map(\.name), id: \.self) { Text($0).bold() }
        }
        .foregroundStyle(Look.text2)
        Divider()
        ForEach(isAll ? added : Array(added.prefix(Self.first)), id: \.key) { each in
          GridRow {
            ImportTickBox(model: model, key: each.key, isOn: each.isOn, spoken: "Add \(each.name)") { EmptyView() }
            Text(each.lastName)
            Text(each.firstName)
            ForEach(shown.listColumns) { detail(each, $0.id) }
          }
        }
      }
      if !isAll, added.count > Self.first {
        Button("Show All \(added.count)") { isAll = true }.buttonStyle(.blueWords)
      }
    }
  }

  @ViewBuilder private func detail(_ student: Rules.ImportNewStudent, _ what: Rules.ListDetail) -> some View {
    switch what {
    case .preferred: Text(student.preferred)
    case .number: Text(student.number).monospacedDigit()
    case .born: Text(student.born).monospacedDigit()
    case .pronouns:
      if student.isFromGender {
        HousePicker(
          "Pronouns for \(student.name)",
          selection: Binding {
            student.pronouns
          } set: {
            model.fix(.init(line: student.line, what: .pronouns), $0)
          }
        ) {
          ForEach(Self.pronouns, id: \.self) { Text($0).tag($0) }
          Text(Import.none).tag("")
        }
        .labelsHidden()
        .fixedSize()
      } else {
        Text(student.pronouns)
      }
    }
  }
}

private struct ImportGroup<Inside: View>: View {
  let title: String
  var count: Int?
  var note = ""
  @ViewBuilder let inside: Inside

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(count.map { "\(title) (\($0))" } ?? title).bold().accessibilityAddTraits(.isHeader)
      inside
      if !note.isEmpty { Text(note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
  }
}

private struct ImportTickBox<Name: View>: View {
  let model: ImportReviewModel
  let key: String
  let isOn: Bool
  let spoken: String
  @ViewBuilder let name: Name

  var body: some View {
    Toggle(
      isOn: Binding {
        isOn
      } set: {
        model.tick([key], $0)
      }
    ) { name }
    .toggleStyle(.houseTick)
    .accessibilityLabel(spoken)
  }
}
