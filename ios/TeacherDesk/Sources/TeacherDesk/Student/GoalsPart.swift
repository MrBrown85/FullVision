import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The student's own goals, then each competency's, with the ones that have none folded away
/// (features/student/web/Goals.tsx).
struct GoalsPart: View {
  let goals: Rules.GoalsShown
  let model: StudentModel
  @FocusState private var isAtFirst: Bool

  var body: some View {
    let (set, rest) = lists
    let hasNone = goals.own.isEmpty && set.isEmpty
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack {
        PartTitle(Labels.goals, level: .h3)
        Spacer()
        // With a goal on every competency there is none to add.
        if !rest.isEmpty {
          Button(Labels.addGoal) {
            model.visit.isRestOpen = true
            isAtFirst = true
          }
          .buttonStyle(.main)
        }
      }
      VStack(alignment: .leading, spacing: 0) {
        ForEach(goals.own, id: \.about) { goal in
          own(goal)
          Look.border.frame(height: 1)
        }
        ForEach(set) { card in
          one(card)
          Look.border.frame(height: 1)
        }
        if hasNone, model.isWhole { none(Labels.noGoals) }
        if !rest.isEmpty {
          if hasNone, model.isWhole { Look.border.frame(height: 1) }
          without(rest)
        }
        if !goals.hasCompetencies, model.isWhole { none(Labels.noCompetencies) }
      }
      .boxed()
    }
  }

  /// Those with a goal or a reflection, and the rest. One being written about stays in the list it was in: a goal that comes
  /// from another device would move it, and take the keyboard from its box.
  private var lists: (set: [Rules.GoalCard], rest: [Rules.GoalCard]) {
    let set = Set(goals.set.map(\.id))
    func isIn(_ card: Rules.GoalCard) -> Bool {
      let writing = model.visit.typing[.goal(card.id)] ?? model.visit.typing[.reflection(card.id)]
      return writing?.isInSet ?? set.contains(card.id)
    }
    return (goals.cards.filter(isIn), goals.cards.filter { !isIn($0) })
  }

  private func none(_ words: String) -> some View {
    Text(words).foregroundStyle(Look.text2).padding(Look.space4)
  }

  private func own(_ goal: Rules.OwnGoal) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space2) {
        Whose(words: "From \(model.name)")
        Text(goal.about).bold()
      }
      Text(goal.text).font(.system(size: Look.textLg)).fixedSize(horizontal: false, vertical: true)
      HStack(spacing: Look.space2) {
        if !goal.status.isEmpty {
          HStack(spacing: 3) {
            ForEach(1..<5) { bar in
              RoundedRectangle(cornerRadius: 2).fill(Double(bar) <= goal.filled ? Look.active : Look.segTrack)
                .frame(width: 18, height: 8)
            }
          }
          .accessibilityHidden(true)
          Text(goal.status).fontWeight(.semibold)
        }
        Spacer(minLength: 0)
        Text(goal.set)
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
    }
    .padding(Look.space4)
  }

  private func one(_ card: Rules.GoalCard) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack {
        Text(card.name).bold().fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        LevelPill(card.level)
      }
      // An open box takes the whole width.
      if isWriting(card) {
        GoalWordsPart(card: card, model: model)
        ReflectionWordsPart(card: card, model: model)
      } else {
        HStack(alignment: .top, spacing: Look.space4) {
          GoalWordsPart(card: card, model: model).frame(maxWidth: .infinity, alignment: .leading)
          ReflectionWordsPart(card: card, model: model).frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .padding(Look.space4)
  }

  private func isWriting(_ card: Rules.GoalCard) -> Bool {
    model.visit.typing[.goal(card.id)] != nil || model.visit.typing[.reflection(card.id)] != nil
  }

  private func without(_ rest: [Rules.GoalCard]) -> some View {
    DisclosureGroup(isExpanded: Bindable(model.visit).isRestOpen) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(rest) { card in
          if card.id != rest.first?.id { Look.dividerSubtle.frame(height: 1) }
          VStack(alignment: .leading, spacing: Look.space2) {
            HStack(spacing: Look.space2) {
              Text(card.name).bold().fixedSize(horizontal: false, vertical: true)
              Spacer(minLength: 0)
              LevelPill(card.level)
              if !isWriting(card) { both(card, isFirst: card.id == rest.first?.id) }
            }
            if isWriting(card) { both(card, isFirst: card.id == rest.first?.id) }
          }
          .padding(.vertical, Look.space2)
        }
      }
      .padding(.top, Look.space3)
    } label: {
      Text(
        """
        \(Text(Labels.addGoalOrReflection).bold()) \
        \(Text(goals.restCount).font(.system(size: Look.textSm)).foregroundStyle(Look.text2))
        """)
    }
    .disclosureGroupStyle(Folded())
    .padding(Look.space4)
  }

  @ViewBuilder private func both(_ card: Rules.GoalCard, isFirst: Bool) -> some View {
    if isFirst {
      GoalWordsPart(card: card, model: model).focused($isAtFirst)
    } else {
      GoalWordsPart(card: card, model: model)
    }
    ReflectionWordsPart(card: card, model: model)
  }
}

/// The teacher's goal for one competency (features/student/web/GoalWords.tsx, `GoalPart`).
struct GoalWordsPart: View {
  let card: Rules.GoalCard
  let model: StudentModel
  @FocusState private var isOnEdit: Bool

  private var box: WordsTyped.Box { .goal(card.id) }

  var body: some View {
    if model.visit.typing[box] != nil {
      WordsBox(
        box: box, visit: model.visit, label: "Goal for \(card.name)",
        placeholder: "What will \(model.name) work on next?"
      ) { typed in
        Task { await model.saveGoal(card.id, typed.text) }
      } more: {
        if !card.goal.isEmpty {
          Button(Labels.removeGoal, role: .destructive) { Task { await model.saveGoal(card.id, "") } }
            .buttonStyle(RemoveButton())
        }
      }
    } else if card.goal.isEmpty {
      Button(Labels.newGoal, action: open).buttonStyle(ChipButton()).accessibilityLabel(
        "\(Labels.newGoal): \(card.name)")
    } else {
      VStack(alignment: .leading, spacing: 6) {
        HStack(spacing: 6) {
          Whose(words: Labels.setByYou, isYou: true)
          Text(card.goalDay.isEmpty ? Labels.goal : "\(Labels.goal) · \(card.goalDay)").fixedSize()
          Button(Labels.edit, action: open).buttonStyle(ChipButton())
            .focused($isOnEdit)
            .onAppear { isOnEdit = model.visit.left == box }
            .accessibilityLabel("\(Labels.edit) \(Labels.goal): \(card.name)")
        }
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        Text(card.goal).font(.system(size: Look.textLg)).fixedSize(horizontal: false, vertical: true)
      }
    }
  }

  private func open() {
    model.visit.typing[box] = WordsTyped(text: card.goal, isInSet: !card.goal.isEmpty || card.hasReflection)
  }
}

/// What the student says of themselves in one competency (`ReflectionPart`).
struct ReflectionWordsPart: View {
  let card: Rules.GoalCard
  let model: StudentModel
  @FocusState private var isOnEdit: Bool

  private var box: WordsTyped.Box { .reflection(card.id) }

  var body: some View {
    if model.visit.typing[box] != nil {
      WordsBox(
        box: box, visit: model.visit, label: "Self-reflection for \(card.name)",
        placeholder: "\(model.name)’s own words about this competency…"
      ) { typed in
        Task { await model.saveReflection(card.id, typed) }
      } more: {
      }
    } else if card.hasReflection {
      VStack(alignment: .leading, spacing: 6) {
        HStack(spacing: 6) {
          Whose(words: "From \(model.name)")
          Text(card.confident.isEmpty ? Labels.howConfident : "\(Labels.howConfident) · \(card.confident)").fixedSize()
          Button(Labels.edit, action: open).buttonStyle(ChipButton())
            .focused($isOnEdit)
            .onAppear { isOnEdit = model.visit.left == box }
            .accessibilityLabel("\(Labels.edit) \(Labels.reflections): \(card.name)")
        }
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        if card.words.isEmpty { Text(Labels.noAnswer).foregroundStyle(Look.text2) } else { Bubble(words: card.words) }
      }
    } else {
      Button(Labels.newReflection, action: open).buttonStyle(ChipButton()).accessibilityLabel(
        "\(Labels.newReflection): \(card.name)")
    }
  }

  private func open() {
    model.visit.typing[box] = WordsTyped(
      text: card.words, confidence: card.confidence, isInSet: !card.goal.isEmpty || card.hasReflection)
  }
}

/// How a student rates themselves, and the four steps of a Core Competency (features/student/model/goals.ts, STEPS).
enum SelfSteps {
  static let names = ["Beginning", "Growing", "Confident", "Leading"]
}

/// A box to write a goal or a reflection in. Return saves, Shift and Return add a line, and Escape leaves it as it was
/// (features/student/web/WordsBox.tsx).
private struct WordsBox<More: View>: View {
  let box: WordsTyped.Box
  let visit: StudentVisit
  let label: String
  let placeholder: String
  let save: (WordsTyped) -> Void
  @ViewBuilder let more: More
  @FocusState private var isIn: Bool

  private var typed: WordsTyped { visit.typing[box] ?? WordsTyped(text: "") }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if case .reflection = box {
        HousePicker(
          Labels.confidence,
          selection: Binding {
            typed.confidence
          } set: {
            visit.typing[box]?.confidence = $0
          }
        ) {
          Text(Labels.pickConfidence).tag(0.0)
          ForEach(SelfSteps.names.indices, id: \.self) { Text(SelfSteps.names[$0]).tag(Double($0 + 1)) }
        }
        .labelsHidden()
        .fixedSize()
      }
      TextField(
        label,
        text: Binding {
          typed.text
        } set: { words in
          // The box can say its words once more as it goes, after it was saved.
          if words != typed.text { visit.typing[box]?.text = words }
        }, prompt: Text(placeholder), axis: .vertical
      )
      .labelsHidden()
      .textFieldStyle(.house)
      .font(.system(size: Look.textMd))
      .lineLimit(3...10)
      .focused($isIn)
      .onKeyPress(.return, phases: .down) { press in
        guard !press.modifiers.contains(.shift) else { return .ignored }
        keep()
        return .handled
      }
      .onExitCommand(perform: leave)
      HStack(spacing: Look.space2) {
        Button(Labels.save, action: keep).buttonStyle(.main)
        Button(Shared.cancel, action: leave)
        more
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onAppear { isIn = true }
  }

  /// The keyboard goes back to Edit.
  private func leave() { (visit.left, visit.typing[box]) = (box, nil) }

  /// With nothing changed it only closes: a newer copy may have come from another device.
  private func keep() {
    guard typed.isChanged else { return leave() }
    visit.left = box
    save(typed)
  }
}
