import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// How it is scored, with only what that needs, and what it is worth.
struct FormScoring: View {
  let form: NewForm

  private var scoring: Rules.ScoringShown { form.shown.scoring }

  var body: some View {
    Section {
      Picker(
        Labels.scoring,
        selection: Binding {
          scoring.way
        } set: {
          form.score(by: $0)
        }
      ) { ForEach(scoring.ways) { Text($0.name).tag($0.id.rawValue) } }
      if scoring.way == "points" { points }
      if !scoring.factor.isEmpty { factor }
      if !form.shown.factoredHint.isEmpty {
        Toggle(Labels.showFactored, isOn: form.isOn(form.shown.showsFactored, .showsFactored))
      }
    } header: {
      Text(Labels.scoring)
    } footer: {
      VStack(alignment: .leading, spacing: 4) {
        FormNote(problem: form.problem(at: "points"), hint: form.shown.pointsSetBy)
        if scoring.isAsLast { FormNote(hint: Labels.asLast) }
        FormNote(hint: scoring.about)
        if !scoring.shareOf.isEmpty {
          Text("\(Text(scoring.share).bold()) \(scoring.shareOf)").foregroundStyle(Color.ink2)
        }
      }
    }
    if scoring.way == "rubric" { FormRubric(form: form) }
    if let words = scoring.byCompetency {
      Section {
        RubricLines(form: form, look: words)
        Button(Labels.useRubric) { Task { await form.follow { try await $0.formWordsUsed() } } }
      } header: {
        Text(Labels.competencyRubric)
      } footer: {
        FormNote(hint: Labels.howScored)
      }
    }
  }

  private var points: some View {
    HStack {
      Text(Labels.maxPoints)
      FormBox(form: form, label: Labels.maxPoints, saved: scoring.points) { form.did(.points, $0) }
        .keyboardType(.decimalPad)
        .multilineTextAlignment(.trailing)
        .disabled(!form.shown.pointsSetBy.isEmpty)
    }
  }

  private var factor: some View {
    Stepper {
      LabeledContent(Labels.factor, value: scoring.factor)
    } onIncrement: {
      form.did(.factorStep, "1")
    } onDecrement: {
      form.did(.factorStep, "-1")
    }
  }
}

/// The rubric it is scored on: the one chosen, or the ways to start one.
private struct FormRubric: View {
  let form: NewForm

  private var scoring: Rules.ScoringShown { form.shown.scoring }

  var body: some View {
    Section {
      if let rubric = scoring.rubric {
        VStack(alignment: .leading, spacing: 2) {
          Text(rubric.name).font(.headline)
          if !scoring.rubricMeta.isEmpty { Text(scoring.rubricMeta).font(.footnote).foregroundStyle(Color.ink2) }
        }
        RubricLines(form: form, look: rubric)
        if scoring.isRubricMade { NavigationLink(Labels.editRubric) { WriteRubric(form: form) } }
        NavigationLink(Labels.pickAnother) { PickRubric(form: form) }
      } else {
        if let last = scoring.last {
          Button {
            Task { _ = await form.use(Door.RubricId(rawValue: last.id)) }
          } label: {
            VStack(alignment: .leading, spacing: 2) {
              Text(Labels.useAgain)
              Text("\(Labels.lastUsed): \(last.name)").font(.footnote).foregroundStyle(Color.ink2)
            }
          }
        }
        NavigationLink(Labels.chooseRubric) { PickRubric(form: form) }.disabled(isOff("choose"))
        NavigationLink(Labels.blankRubric) { WriteRubric(form: form) }
        NavigationLink(Labels.copyFrom) { PickRubric(form: form, isFromAnother: true) }.disabled(isOff("copy"))
      }
    } header: {
      Text(Labels.rubric)
    } footer: {
      let problem = form.problem(at: "rubric")
      FormNote(problem: problem.isEmpty ? form.problem(at: "each") : problem)
    }
  }

  private func isOff(_ start: String) -> Bool { scoring.starts.first { $0.id == start }?.isOff == true }
}

/// A rubric to read: each criterion, which opens on what every level says. On pair or group work, whether it is graded
/// for each student.
struct RubricLines: View {
  let form: NewForm
  let look: Rules.RubricLook

  var body: some View {
    ForEach(look.rows) { row in
      DisclosureGroup {
        ForEach(look.heads, id: \.key) { head in
          let cell = row.cells.first { $0.key == head.key }
          VStack(alignment: .leading, spacing: 2) {
            Text(head.name).font(.footnote.bold()).foregroundStyle(LevelLook(head.tone).text)
            Text(([cell?.words ?? ""] + (cell?.boxes ?? [])).filter { !$0.isEmpty }.joined(separator: "\n"))
              .font(.subheadline).foregroundStyle(Color.ink)
          }
        }
        if let each = row.each {
          Toggle(
            Labels.gradeEach,
            isOn: Binding {
              each
            } set: { _ in
              form.did(.each, row.id.rawValue)
            })
        }
      } label: {
        Text(row.name).foregroundStyle(Color.ink)
      }
    }
  }
}
