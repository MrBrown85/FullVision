import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// One real student's grade with the settings as they stand (features/class-settings/web/CheckCard.tsx).
struct CheckCard: View {
  let model: GradingModel
  let style: Door.GradingStyle

  var body: some View {
    SettingsCard(title: Labels.checkStudent) {
      if let check = model.check { grade(check) } else { Hint(Labels.addStudentsToCheck) }
    }
  }

  @ViewBuilder private func grade(_ check: Rules.CheckNow) -> some View {
    Hint(Labels.aboutCheck)
    HousePicker(
      Labels.student,
      selection: Binding {
        check.chosen
      } set: {
        model.student = $0
      }
    ) { ForEach(check.students) { Text($0.name).tag($0.id) } }
    .labelsHidden()
    .buttonSizing(.flexible)
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(Labels.overallGrade).fontWeight(.semibold)
      Text(check.overall).font(.system(size: Look.text2xl, weight: .bold))
      if !check.was.isEmpty { Hint(check.was) }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    .accessibilityElement(children: .combine)
    if !check.letters.isEmpty { letters(check) }
    competencies(check)
    if style == .proficiency { Hint(Labels.noPercent) } else { course(check.checked) }
  }

  private func head(_ name: String, _ more: String) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Divider()
      Text("\(Text(name).fontWeight(.semibold)) \(Text("· \(more)").foregroundStyle(Look.text2))")
    }
  }

  private func letters(_ check: Rules.CheckNow) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      head(Labels.lettersChange, check.lettersOf)
      ForEach(check.letters) { change in
        HStack {
          Text(change.name)
          Spacer(minLength: Look.space2)
          Text("\(change.from) → \(change.to)").bold()
        }
      }
      if !check.lettersMore.isEmpty { Hint(check.lettersMore) }
    }
  }

  private func competencies(_ check: Rules.CheckNow) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      head(Labels.competencies, check.method)
      if style == .letter { Hint(Labels.notInPercent) }
      if check.competencies.isEmpty { Hint(Labels.noCompetencies) }
      Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: Look.space2, verticalSpacing: 6) {
        ForEach(check.competencies, id: \.key) { line in
          GridRow {
            Text(line.code).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
              .frame(minWidth: 52, alignment: .leading)
            Text(line.scores).foregroundStyle(Look.text2).frame(maxWidth: .infinity, alignment: .leading)
            Text(line.level).bold().gridColumnAlignment(.trailing)
          }
        }
      }
    }
  }

  private func course(_ checked: Door.CheckedStudent) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      head(Labels.courseMark, checked.categories.isEmpty ? Labels.pointsOfPossible : Labels.weightedCategories)
      if !checked.categories.isEmpty {
        Grid(alignment: .leading, horizontalSpacing: Look.space2, verticalSpacing: 6) {
          GridRow {
            Hint(Labels.category).frame(maxWidth: .infinity, alignment: .leading)
            Hint(Labels.earned).gridColumnAlignment(.trailing)
            Hint(Labels.weight).gridColumnAlignment(.trailing)
          }
          ForEach(checked.categories, id: \.key) { category in
            GridRow {
              Text(category.name)
              Text(category.earned.isEmpty ? "—" : category.earned)
              Text("\(category.weight.formatted())%")
            }
          }
        }
        .monospacedDigit()
      }
      HStack {
        Text(Labels.courseMark)
        Spacer(minLength: Look.space2)
        Text(checked.course.isEmpty ? "—" : checked.course)
      }
      .bold()
    }
  }
}
