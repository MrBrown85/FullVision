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
    Section(Labels.students) {
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack(spacing: Look.space3) {
          Button("\(students.button) ▾") { isChoosing.toggle() }.accessibilityLabel(students.button)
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
        FormNote(problem: model.problem(at: "students"), hint: isChoosing ? "" : students.names)
        if isChoosing { chooser }
      }
      if let own = students.ownTeams { ownTeams(own) }
      if !isChoosing, let teams = students.teams { TeamsPart(teams: teams, model: model) }
    }
  }

  private var chooser: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space2) {
        Text(Labels.chooseStudents).bold()
        Text(students.count).foregroundStyle(Look.text2).spoken(students.count)
        Spacer(minLength: 0)
        Button(Labels.chooseAll) { model.did(.everyone) }
        Button(Labels.chooseNone) { model.did(.nobody) }
        Button(Labels.done) { isChoosing = false }
      }
      Wrapping(across: 6, down: 6) {
        ForEach(students.people) { one in
          PressChip(name: one.name, isOn: one.isIn) { model.did(.student, one.id.rawValue) }
        }
      }
    }
  }

  /// Students make their own pairs or groups.
  @ViewBuilder private func ownTeams(_ own: Rules.OwnTeams) -> some View {
    Toggle(own.name, isOn: on(own.isOn, .ownGroups))
    if own.isOn { Toggle(Labels.ownPermission, isOn: on(own.needsPermission, .ownPermission)) }
    if own.isOn, !own.most.isEmpty {
      LabeledContent(Labels.ownMost) {
        TypedStep(words: own.most, isLeast: own.isLeast) {
          model.did(.ownMost, $0)
        } step: {
          model.did(.ownMostStep, String($0))
        }
      }
    }
  }

  private func on(_ isOn: Bool, _ does: Rules.FormDoes) -> Binding<Bool> {
    Binding {
      isOn
    } set: {
      model.did(does, $0)
    }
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
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space2) {
        Text(teams.title).bold()
        if !teams.said.isEmpty {
          Text(teams.said).lineLimit(1).spoken(teams.said)
          Button(Shared.undo) { does(.undo) }.buttonStyle(.plain).foregroundStyle(Look.link)
        }
        Spacer(minLength: 0)
        Button(teams.deals) { does(.deal) }
        Button(Labels.manual) { does(.byHand) }.disabled(teams.isByHand && !teams.teams.isEmpty)
      }
      if let count = teams.groupCount {
        HStack(spacing: Look.space2) {
          Text("\(Labels.groupCount): \(Int(count))")
          Stepper(Labels.groupCount) {
            does(.more)
          } onDecrement: {
            does(.fewer)
          }
          .labelsHidden()
          Text(teams.sizes).foregroundStyle(Look.text2)
        }
      }
      if teams.teams.isEmpty {
        Text(teams.hint).foregroundStyle(Look.text2)
      } else {
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: 220), spacing: Look.space2, alignment: .top)], spacing: Look.space2
        ) {
          ForEach(teams.teams, id: \.name, content: card)
        }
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
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack {
        Text(team.name).bold()
        Text(team.count).foregroundStyle(Look.text2)
      }
      ForEach(team.people) { one in
        HStack(spacing: Look.space1) {
          Text(one.name).lineLimit(1)
          Spacer(minLength: 0)
          Menu {
            ForEach(places.filter { $0.at != team.at }, id: \.name) { place in
              Button(place.name) { does(.move, one.id.rawValue, to: place.at) }
            }
          } label: {
            Image(systemName: "ellipsis")
          }
          .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
          .accessibilityLabel("\(Labels.moveTo) \(one.name)")
        }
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
    .padding(Look.space2)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface)
        .strokeBorder(over == team.name ? Look.active : Look.border, lineWidth: over == team.name ? 2 : 1)
    }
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
}
