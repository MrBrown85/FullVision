import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// How it is scored, with only what that needs, and what it is worth (web/Scoring.tsx, web/Worth.tsx).
struct FormScoring: View {
  let model: NewAssessmentModel
  @State private var factor = ""
  @FocusState private var isInFactor: Bool

  private static let common = ["10", "25", "50", "100"]

  private var scoring: Rules.ScoringShown { model.shown.scoring }

  var body: some View {
    Section(Labels.scoring) {
      VStack(alignment: .leading, spacing: Look.space2) {
        Picker(
          Labels.scoring,
          selection: Binding {
            scoring.way
          } set: {
            model.score(by: $0)
          }
        ) { ForEach(scoring.ways) { Text($0.name).tag($0.id.rawValue) } }
        .pickerStyle(.segmented)
        .labelsHidden()
        FormNote(hint: scoring.isAsLast ? Labels.asLast : "")
        FormNote(hint: scoring.about)
      }
      if !scoring.factor.isEmpty { factorRow }
      if scoring.way == "points" { points }
      if let words = scoring.byCompetency { byCompetency(words) }
      if scoring.way == "rubric" { FormRubric(scoring: scoring, model: model) }
      worth
      if !model.shown.factoredHint.isEmpty {
        VStack(alignment: .leading, spacing: Look.space1) {
          Toggle(
            Labels.showFactored,
            isOn: Binding {
              model.shown.showsFactored
            } set: {
              model.did(.showsFactored, $0)
            })
          FormNote(hint: model.shown.factoredHint)
        }
      }
    }
  }

  /// Each letter goes to the form as it comes (FormText).
  private var heardAtOnce: Binding<String> {
    Binding {
      factor
    } set: { now in
      guard now != factor else { return }
      factor = now
      model.did(.factor, now)
    }
  }

  private var factorRow: some View {
    LabeledContent(Labels.factor) {
      HStack(spacing: Look.space1) {
        TextField(Labels.factor, text: heardAtOnce)
          .labelsHidden()
          .multilineTextAlignment(.trailing)
          .frame(width: 56)
          .focused($isInFactor)
          .onChange(of: scoring.factor, initial: true) { if !isInFactor { factor = scoring.factor } }
          .onChange(of: isInFactor) { _, now in if !now { model.did(.factorLeft) } }
          .onChange(of: model.shown.scoring) { if !isInFactor { factor = scoring.factor } }
        Stepper(Labels.factor) {
          isInFactor = false
          model.did(.factorStep, "1")
        } onDecrement: {
          isInFactor = false
          model.did(.factorStep, "-1")
        }
        .labelsHidden()
      }
    }
    .help(scoring.factorTip)
  }

  private var points: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: Look.space3) {
        FormText(label: Labels.maxPoints, saved: scoring.points) { model.did(.points, $0) }.frame(maxWidth: 240)
        Picker(
          Labels.commonPoints,
          selection: Binding {
            scoring.common
          } set: {
            model.did(.points, $0)
          }
        ) { ForEach(Self.common, id: \.self) { Text($0).tag($0) } }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
      }
      .disabled(!model.shown.pointsSetBy.isEmpty)
      FormNote(problem: model.problem(at: "points"), hint: model.shown.pointsSetBy)
    }
  }

  /// The words the ticked competencies are scored by, while there is no rubric.
  private func byCompetency(_ words: Rules.RubricLook) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        VStack(alignment: .leading, spacing: 2) {
          Text(Labels.competencyRubric).bold()
          Text(Labels.howScored).font(.callout).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        Button(Labels.editWording) { model.window = .wording }
        Button(Labels.useRubric) { Task { await model.follow { try await $0.formWordsUsed() } } }
      }
      RubricGridPart(look: words) { model.did(.each, $0.rawValue) }
      Text(Labels.aboutWording).font(.callout).foregroundStyle(Look.text2)
    }
  }

  /// Its share of its category, beside the others there.
  @ViewBuilder private var worth: some View {
    if !scoring.shareOf.isEmpty {
      HStack(spacing: Look.space3) {
        if !scoring.parts.isEmpty {
          GeometryReader { room in
            let all = scoring.parts.reduce(0) { $0 + $1.size }
            HStack(spacing: 1) {
              ForEach(Array(scoring.parts.enumerated()), id: \.offset) { _, part in
                (part.isThis ? Look.active : Look.dividerHeavy)
                  .frame(width: max(0, room.size.width * part.size / max(all, 0.001) - 1))
                  .help(part.name)
              }
            }
          }
          .frame(height: 10)
          .clipShape(.capsule)
          .accessibilityHidden(true)
        }
        Text("\(Text(scoring.share).bold()) \(scoring.shareOf)").fixedSize()
      }
    }
  }
}

/// The rubric it is scored on: the one chosen, or the ways to start one (web/rubric/RubricPart.tsx).
private struct FormRubric: View {
  let scoring: Rules.ScoringShown
  let model: NewAssessmentModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let rubric = scoring.rubric, model.start == nil {
        chosen(rubric)
      } else {
        if scoring.rubric == nil { starts }
        FormNote(problem: model.problem(at: "rubric"))
        opened
        if scoring.rubric == nil, model.start == nil || model.start == .blank, let last = scoring.last { again(last) }
      }
    }
  }

  private func chosen(_ rubric: Rules.RubricLook) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Text(rubric.name).bold().help(scoring.rubricTip)
        Text(scoring.rubricMeta).foregroundStyle(Look.text2).lineLimit(1)
        Spacer(minLength: 0)
        Button(Labels.editRubric) { model.editRubric(isMade: scoring.isRubricMade) }
        Button(Labels.pickAnother) { model.start = .choose }
      }
      RubricGridPart(look: rubric) { model.did(.each, $0.rawValue) }
      FormNote(problem: model.problem(at: "each"))
    }
  }

  private var starts: some View {
    HStack(spacing: Look.space2) {
      ForEach(scoring.starts) { start in
        let isOpen = model.start?.rawValue == start.id
        Button {
          model.press(start.id)
        } label: {
          VStack(alignment: .leading, spacing: 2) {
            Text(start.name).bold()
            Text(start.about).font(.callout).foregroundStyle(Look.text2)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(Look.space3)
          .background {
            RoundedRectangle(cornerRadius: Look.radius).fill(isOpen ? Look.activeLight : Look.surface)
              .strokeBorder(isOpen ? Look.active : Look.border)
          }
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(start.isOff)
        .accessibilityAddTraits(isOpen ? .isSelected : [])
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.startRubric)
  }

  @ViewBuilder private var opened: some View {
    switch model.start {
    case .blank:
      if let blank = scoring.blank {
        RubricEditor(
          shown: blank, isWindow: false, act: model.blankDid, removeAsk: { _ in nil },
          cancel: { Task { await model.leaveBlank() } }, save: { Task { await model.saveBlank() } })
      }
    case .choose: RubricPick(model: model, from: nil)
    case .copy: RubricPick(model: model, from: .another)
    case nil: EmptyView()
    }
  }

  private func again(_ last: Rules.RubricNamed) -> some View {
    HStack(spacing: Look.space1) {
      Text("\(Labels.lastUsed) \(Text(last.name).bold())").foregroundStyle(Look.text2)
      Button(Labels.useAgain) { model.use(Door.RubricId(rawValue: last.id)) }
        .buttonStyle(.plain).foregroundStyle(Look.link)
    }
    .font(.callout)
  }
}

extension NewAssessmentModel {
  func openBlank() async {
    guard shown.scoring.way == "rubric" else { return start = nil }
    start = .blank
    change { try await $0.formBlankOpened() }
  }

  /// A second press closes the one that is open. What was written on a blank one stays.
  func press(_ id: String) {
    guard let next = Start(rawValue: id), next != start else { return start = nil }
    if next == .blank { Task { await openBlank() } } else { start = next }
  }

  func blankDid(_ act: Rules.RubricAct) { change { try await $0.formBlankDid(act) } }

  func leaveBlank() async {
    if await follow({ try await $0.formBlankCancelled() }) == "closed" { start = nil }
  }

  func saveBlank() async {
    await follow { try await $0.formBlankSaved() }
    if shown.scoring.blank == nil { start = nil }
  }

  func use(_ id: Door.RubricId?) {
    Task {
      await follow { try await $0.formRubricUsed(id) }
      if shown.scoring.rubric != nil || id == nil { start = nil }
    }
  }

  func copy(_ id: Door.RubricId, from: Door.ClassId) {
    Task {
      await follow { try await $0.formRubricCopied(from, id: id) }
      if shown.scoring.rubric != nil { start = nil }
    }
  }

  /// One not saved yet opens on the form. One of the class's opens in a window.
  func editRubric(isMade: Bool) {
    Task {
      if isMade { return await openBlank() }
      if await follow({ try await $0.formRubricEdited() }) == "open" { window = .rubric }
    }
  }
}
