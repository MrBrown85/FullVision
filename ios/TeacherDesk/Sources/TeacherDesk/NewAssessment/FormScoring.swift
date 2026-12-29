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
    FormCard(title: Labels.scoring) {
      Segments(
        Labels.scoring,
        selection: Binding {
          scoring.way
        } set: {
          model.score(by: $0)
        }
      ) { ForEach(scoring.ways) { Text($0.name).tag($0.id.rawValue) } }
      .labelsHidden()
      .fixedSize()
      Spacer(minLength: 0)
      if !scoring.factor.isEmpty { factorPart }
    } content: {
      if scoring.isAsLast { FormNote(hint: Labels.asLast) }
      if let words = scoring.byCompetency { byCompetency(words) }
      if scoring.way == "rubric" { FormRubric(scoring: scoring, model: model) }
      if scoring.way == "points" { points }
      if !scoring.about.isEmpty { FormNote(hint: scoring.about) }
      worth
      if !model.shown.factoredHint.isEmpty {
        FormSwitch(
          name: Labels.showFactored, hint: model.shown.factoredHint,
          isOn: Binding {
            model.shown.showsFactored
          } set: {
            model.did(.showsFactored, $0)
          })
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

  private var factorPart: some View {
    HStack(spacing: Look.space2) {
      FormLabel(words: Labels.factor)
      HouseStepper(name: Labels.factor) {
        isInFactor = false
        model.did(.factorStep, "1")
      } less: {
        isInFactor = false
        model.did(.factorStep, "-1")
      } middle: {
        TextField(Labels.factor, text: heardAtOnce)
          .labelsHidden()
          .frame(width: 48)
          .focused($isInFactor)
          .onChange(of: scoring.factor, initial: true) { if !isInFactor { factor = scoring.factor } }
          .onChange(of: isInFactor) { _, now in if !now { model.did(.factorLeft) } }
          .onChange(of: model.shown.scoring) { if !isInFactor { factor = scoring.factor } }
      }
      .controlSize(.large)
    }
    .help(scoring.factorTip)
  }

  private var points: some View {
    VStack(alignment: .leading, spacing: 5) {
      FormLabel(words: Labels.maxPoints)
      HStack(spacing: Look.space3) {
        FormText(label: Labels.maxPoints, saved: scoring.points) { model.did(.points, $0) }
          .labelsHidden()
          .textFieldStyle(.house).controlSize(.large)
          .frame(width: 96)
        Segments(
          Labels.commonPoints,
          selection: Binding {
            scoring.common
          } set: {
            model.did(.points, $0)
          }
        ) { ForEach(Self.common, id: \.self) { Text($0).tag($0) } }
        .labelsHidden()
        .fixedSize()
      }
      .disabled(!model.shown.pointsSetBy.isEmpty)
      FormNote(problem: model.problem(at: "points"))
      FormNote(hint: model.shown.pointsSetBy)
    }
  }

  /// The words the ticked competencies are scored by, while there is no rubric.
  private func byCompetency(_ words: Rules.RubricLook) -> some View {
    RubricCard(label: Labels.competencyRubric) {
      Text(Labels.competencyRubric).bold()
      Text(Labels.howScored).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
    } buttons: {
      Button(Labels.editWording) { model.window = .wording }
      Button(Labels.useRubric) { Task { await model.follow { try await $0.formWordsUsed() } } }
        .buttonStyle(.main)
    } content: {
      RubricGridPart(look: words) { model.did(.each, $0.rawValue) }
    } foot: {
      Text(Labels.aboutWording)
    }
  }

  /// Its share of its category, beside the others there.
  @ViewBuilder private var worth: some View {
    if !scoring.shareOf.isEmpty {
      VStack(alignment: .leading, spacing: Look.space2) {
        if !scoring.parts.isEmpty { ShareBar(parts: scoring.parts) }
        HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
          Text(scoring.share).bold().foregroundStyle(Look.link).fixedSize()
          Text(scoring.shareOf).foregroundStyle(Look.text2).multilineTextAlignment(.trailing)
            .frame(maxWidth: .infinity, alignment: scoring.share.isEmpty ? .leading : .trailing)
        }
        .font(.system(size: Look.textSm))
      }
    }
  }
}

/// The category's work side by side, each as wide as it counts, with this one in blue.
private struct ShareBar: View {
  let parts: [Rules.SharePiece]
  private static let gap: CGFloat = 2

  var body: some View {
    GeometryReader { room in
      let all = max(parts.reduce(0) { $0 + $1.size }, 0.001)
      let free = room.size.width - Self.gap * CGFloat(parts.count - 1)
      HStack(spacing: Self.gap) {
        ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
          (part.isThis ? Look.active : Look.border).frame(width: max(1, free * part.size / all)).help(part.name)
        }
      }
    }
    .frame(height: 14)
    .clipShape(.rect(cornerRadius: Look.radiusXs))
    .accessibilityHidden(true)
  }
}

/// A rubric, or a way to start one: its name and buttons, what is in it, and a line under it (web/rubric/RubricCard.tsx).
struct RubricCard<Name: View, Buttons: View, Content: View, Under: View>: View {
  let label: String
  @ViewBuilder let name: Name
  @ViewBuilder let buttons: Buttons
  @ViewBuilder let content: Content
  @ViewBuilder let foot: Under

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: Look.space3) {
        name
        Spacer(minLength: 0)
        HStack(spacing: Look.space2) { buttons }.fixedSize()
      }
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .background(Look.bgSecondary, in: .rect(topLeadingRadius: Look.radius, topTrailingRadius: Look.radius))
      content
      if Under.self != EmptyView.self {
        HStack(spacing: Look.space4) { foot }
          .font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          .padding(EdgeInsets(top: Look.space2, leading: Look.space4, bottom: Look.space3, trailing: Look.space4))
          .frame(maxWidth: .infinity, alignment: .leading)
          .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
      }
    }
    .background(Look.surface, in: shape)
    .overlay { shape.strokeBorder(Look.border) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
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
      RubricCard(label: Labels.rubric) {
        Text(rubric.name).bold().help(scoring.rubricTip)
        Text(scoring.rubricMeta).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1)
      } buttons: {
        Button(Labels.editRubric) { model.editRubric(isMade: scoring.isRubricMade) }
        Button(Labels.pickAnother) { model.start = .choose }
      } content: {
        RubricGridPart(look: rubric) { model.did(.each, $0.rawValue) }
      } foot: {
        EmptyView()
      }
      FormNote(problem: model.problem(at: "each"))
    }
  }

  private var starts: some View {
    HStack(spacing: Look.space3) {
      ForEach(scoring.starts) { start in
        StartCard(start: start, isOpen: model.start?.rawValue == start.id) { model.press(start.id) }
      }
    }
    .fixedSize(horizontal: false, vertical: true)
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
      FormWords(words: Labels.useAgain) { model.use(Door.RubricId(rawValue: last.id)) }
    }
    .font(.system(size: Look.textSm))
  }
}

/// One of the three ways to start a rubric (web/rubric/Starts.tsx).
private struct StartCard: View {
  /// One that is off is told by its ground and its words, not faded.
  private struct AsDrawn: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
      configuration.label.opacity(configuration.isPressed ? 0.7 : 1)
    }
  }

  let start: Rules.RubricStartShown
  let isOpen: Bool
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    Button(action: press) {
      VStack(alignment: .leading, spacing: 2) {
        Text(start.name).font(.system(size: Look.textBase, weight: .bold))
          .foregroundStyle(start.isOff ? Look.text2 : Look.text)
        Text(start.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      .multilineTextAlignment(.leading)
      .padding(Look.space3)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(isOpen ? Look.activeLight : start.isOff ? Look.bg : Look.surface, in: shape)
      .overlay { shape.strokeBorder(isOpen ? Look.active : isOver && !start.isOff ? Look.text3 : Look.border) }
      .contentShape(.rect)
    }
    .buttonStyle(AsDrawn())
    .disabled(start.isOff)
    .onHover { isOver = $0 }
    .accessibilityLabel(start.name)
    .accessibilityHint(start.about)
    .accessibilityAddTraits(isOpen ? .isSelected : [])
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
