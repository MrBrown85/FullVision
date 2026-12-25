import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.NewAssessmentLabels

/// Who it is for, and whether they do it alone, in pairs or in groups (web/Students.tsx, web/Teams.tsx).
struct FormStudents: View {
  let students: Rules.StudentsShown
  let model: NewAssessmentModel
  @State private var isChoosing = false

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      FormLabel(words: Labels.students)
      HStack(spacing: Look.space3) {
        ChooseButton(words: students.button, isOpen: isChoosing, isWrong: !problem.isEmpty) { isChoosing.toggle() }
        Picker(
          Labels.howTogether,
          selection: Binding {
            students.way
          } set: {
            model.did(.way, $0)
          }
        ) { ForEach(students.ways) { Text($0.name).tag($0.id) } }
        .pickerStyle(.segmented).labelsHidden().fixedSize()
      }
      FormNote(problem: problem, hint: isChoosing ? "" : students.names)
      if isChoosing { chooser }
      if let own = students.ownTeams { ownTeams(own) }
      if !isChoosing, let teams = students.teams { TeamsPart(teams: teams, model: model) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var problem: String { model.problem(at: "students") }

  /// A chip for each student, on while the work is for them (web/ChooseStudents.tsx).
  private var chooser: some View {
    FormPanel(title: Labels.chooseStudents) {
      Text(students.count).spoken(students.count)
    } ways: {
      Button(Labels.chooseAll) { model.did(.everyone) }
      Button(Labels.chooseNone) { model.did(.nobody) }
      Button(Labels.done) { isChoosing = false }.buttonStyle(.borderedProminent)
    } content: {
      ScrollView {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 190), spacing: Look.space2)], spacing: Look.space2) {
          ForEach(students.people) { one in PersonChip(one: one) { model.did(.student, one.id.rawValue) } }
        }
        .padding(2)
      }
      .scrollBounceBehavior(.basedOnSize)
      .frame(maxHeight: 320)
      .fixedSize(horizontal: false, vertical: true)
    }
  }

  /// Students make their own pairs or groups.
  private func ownTeams(_ own: Rules.OwnTeams) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      FormSwitch(name: own.name, isOn: on(own.isOn, .ownGroups))
      if own.isOn { FormSwitch(name: Labels.ownPermission, isOn: on(own.needsPermission, .ownPermission)) }
      if own.isOn, !own.most.isEmpty {
        HStack(spacing: Look.space2) {
          FormLabel(words: Labels.ownMost)
          Spacer(minLength: 0)
          TypedStep(words: own.most, isLeast: own.isLeast) {
            model.did(.ownMost, $0)
          } step: {
            model.did(.ownMostStep, String($0))
          }
        }
      }
    }
    .frame(maxWidth: 420)
  }

  private func on(_ isOn: Bool, _ does: Rules.FormDoes) -> Binding<Bool> {
    Binding {
      isOn
    } set: {
      model.did(does, $0)
    }
  }
}

/// A setting that is on or off, with its name before the switch (ui/SwitchRow.tsx).
struct FormSwitch: View {
  let name: String
  var hint = ""
  @Binding var isOn: Bool

  var body: some View {
    Toggle(isOn: $isOn) {
      VStack(alignment: .leading, spacing: 2) {
        FormLabel(words: name)
        FormNote(hint: hint)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .toggleStyle(.switch)
    .accessibilityLabel(name)
  }
}

/// Opens Choose Students. It looks as the menus over it do (web/Students.module.css, .choose).
private struct ChooseButton: View {
  let words: String
  let isOpen: Bool
  let isWrong: Bool
  let press: () -> Void

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 10)
    Button(action: press) {
      HStack(spacing: Look.space2) {
        Text(words)
        Spacer(minLength: 0)
        Image(systemName: "chevron.down").font(.system(size: 9, weight: .semibold)).foregroundStyle(Look.text3)
      }
      .padding(.leading, 14)
      .padding(.trailing, 10)
      .frame(height: Look.space10)
      .frame(minWidth: 200)
      .background(Look.surface, in: shape)
      .overlay { shape.strokeBorder(isWrong ? Look.score1Text : Look.border) }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .fixedSize()
    .accessibilityLabel(words)
    .accessibilityAddTraits(isOpen ? .isSelected : [])
  }
}

/// A box in the form with a line of its own over it: its name, what it says, and its buttons at the right.
private struct FormPanel<Said: View, Ways: View, Content: View>: View {
  let title: String
  @ViewBuilder let said: Said
  @ViewBuilder let ways: Ways
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        Text(title).bold()
        said
        Spacer(minLength: 0)
        HStack(spacing: Look.space2) { ways }.fixedSize()
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      content
    }
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(title)
  }
}

/// A student's initials, small, beside the name.
private struct SmallPicture: View {
  let one: Rules.PersonShown
  var isOut = false

  var body: some View {
    Text(one.initials).font(.system(size: 9, weight: .bold)).foregroundStyle(Look.onFill)
      .frame(width: 18, height: 18)
      .background(isOut ? Look.border2 : Look.colour(one.colour), in: .circle)
      .accessibilityHidden(true)
  }
}

private struct PersonChip: View {
  let one: Rules.PersonShown
  let press: () -> Void

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    Button(action: press) {
      HStack(spacing: Look.space2) {
        SmallPicture(one: one, isOut: !one.isIn)
        Text(one.name).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
        Circle().fill(one.isIn ? Look.activeFill : .clear)
          .strokeBorder(one.isIn ? Look.activeFill : Look.border, lineWidth: 1.6)
          .overlay {
            if one.isIn {
              Image(systemName: "checkmark").font(.system(size: 9, weight: .bold)).foregroundStyle(Look.onFill)
            }
          }
          .frame(width: 18, height: 18)
      }
      .font(.system(size: Look.textBase))
      .foregroundStyle(one.isIn ? Look.text : Look.text3)
      .padding(.horizontal, Look.space2)
      .frame(height: Look.space10)
      .background(one.isIn ? Look.active.opacity(0.07) : .clear, in: shape)
      .overlay { shape.strokeBorder(one.isIn ? Look.active.opacity(0.35) : Look.border) }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(one.name)
    .accessibilityAddTraits(one.isIn ? .isSelected : [])
  }
}

/// A number among other words, "8 Min", to type or step.
struct TypedStep: View {
  let words: String
  let isLeast: Bool
  let type: (String) -> Void
  let step: (Int) -> Void
  @State private var typed = ""

  var body: some View {
    HStack(spacing: Look.space1) {
      TextField("", text: $typed)
        .labelsHidden()
        .multilineTextAlignment(.trailing)
        .frame(width: 90)
        .onSubmit { if typed != words { type(typed) } }
        .onChange(of: words, initial: true) { typed = words }
      Stepper {
        Text(words)
      } onIncrement: {
        step(1)
      } onDecrement: {
        if !isLeast { step(-1) }
      }
      .labelsHidden()
    }
  }
}

/// The pairs or groups: dealt, or filled by dragging students into them or by each one's menu.
private struct TeamsPart: View {
  let teams: Rules.TeamsShown
  let model: NewAssessmentModel
  @State private var held: Door.StudentId?
  @State private var over: String?

  private static let type = UTType(importedAs: "ca.fullvision.moved-student")

  var body: some View {
    FormPanel(title: teams.title) {
      if !teams.said.isEmpty {
        Text(teams.said).lineLimit(1).spoken(teams.said)
        FormWords(words: Shared.undo) { does(.undo) }
      }
    } ways: {
      WayButton(words: teams.deals, isOn: !teams.isByHand) { does(.deal) }
      WayButton(words: Labels.manual, isOn: teams.isByHand) { does(.byHand) }
    } content: {
      if let count = teams.groupCount {
        HStack(spacing: Look.space3) {
          Text(Labels.groupCount)
          Text("\(Int(count))").monospacedDigit().foregroundStyle(Look.text)
          Stepper(Labels.groupCount) {
            does(.more)
          } onDecrement: {
            does(.fewer)
          }
          .labelsHidden()
          Text(teams.sizes)
        }
        .font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      if teams.teams.isEmpty {
        Text(teams.hint).font(.system(size: Look.textBase)).foregroundStyle(Look.text2)
          .frame(maxWidth: .infinity).padding(Look.space5)
      } else {
        ScrollView {
          LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 220), spacing: Look.space3, alignment: .top)], spacing: Look.space3
          ) { ForEach(teams.teams, id: \.name, content: card) }
          .padding(3)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: 420)
        .fixedSize(horizontal: false, vertical: true)
      }
    }
  }

  private func does(_ does: Rules.TeamDoes, _ student: String = "", to: Double? = nil) {
    model.change {
      try await $0.teamDid(does, student: student, to: to)
      return try await $0.readFormShown()
    }
  }

  private var places: [(at: Double?, name: String)] {
    let made = teams.teams.map { ($0.at, $0.name) }
    return made.contains { $0.0 == nil } ? made : made + [(nil, Labels.unassigned)]
  }

  private func card(_ team: Rules.TeamShown) -> some View {
    let isOver = over == team.name
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    return VStack(alignment: .leading, spacing: Look.space1) {
      HStack {
        Text(team.name)
        Spacer(minLength: 0)
        Text(team.count)
      }
      .font(.system(size: Look.textXs, weight: .bold)).foregroundStyle(Look.text2)
      ForEach(team.people) { member($0, of: team) }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, minHeight: 60, alignment: .topLeading)
    .background {
      shape.fill(isOver ? Look.active.opacity(0.06) : Look.bg).strokeBorder(isOver ? Look.active : Look.border)
    }
    .background { if isOver { shape.inset(by: -1.5).stroke(Look.active.opacity(0.15), lineWidth: 3) } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(team.name)
    .onDrop(
      of: [Self.type],
      isTargeted: Binding {
        over == team.name
      } set: {
        over = $0 ? team.name : over == team.name ? nil : over
      }
    ) { _ in
      guard let one = held else { return false }
      held = nil
      does(.move, one.rawValue, to: team.at)
      return true
    }
  }
  private func member(_ one: Rules.PersonShown, of team: Rules.TeamShown) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    return HStack(spacing: Look.space2) {
      SmallPicture(one: one)
      Text(one.name).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
      Menu {
        ForEach(places.filter { $0.at != team.at }, id: \.name) { place in
          Button(place.name) { does(.move, one.id.rawValue, to: place.at) }
        }
      } label: {
        Image(systemName: "ellipsis")
      }
      .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
      .frame(width: Look.space8, height: Look.space8)
      .accessibilityLabel("\(Labels.moveTo) \(one.name)")
    }
    .font(.system(size: Look.textSm))
    .padding(EdgeInsets(top: 2, leading: Look.space2, bottom: 2, trailing: 2))
    .background { shape.fill(Look.surface).strokeBorder(Look.border) }
    .opacity(held == one.id && over != nil ? 0.35 : 1)
    .contentShape(.rect)
    .onDrag {
      held = one.id
      let item = NSItemProvider()
      item.registerDataRepresentation(for: Self.type, visibility: .ownProcess) { done in
        done(Data(), nil)
        return nil
      }
      return item
    }
  }
}

/// One of two ways to fill the teams, filled in while it is the one in use.
private struct WayButton: View {
  let words: String
  let isOn: Bool
  let press: () -> Void

  var body: some View {
    if isOn {
      Button(words, action: press).buttonStyle(.borderedProminent).accessibilityAddTraits(.isSelected)
    } else {
      Button(words, action: press)
    }
  }
}
