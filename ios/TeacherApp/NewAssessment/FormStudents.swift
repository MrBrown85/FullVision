import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// Who it is for, and whether they do it alone, in pairs or in groups.
struct FormStudents: View {
  let form: NewForm

  private var students: Rules.StudentsShown { form.shown.students }

  var body: some View {
    Section {
      NavigationLink {
        ChooseStudents(form: form)
      } label: {
        LabeledContent(Labels.students, value: students.button)
      }
      Picker(Labels.howTogether, selection: form.chosen(students.way, .way)) {
        ForEach(students.ways) { Text($0.name).tag($0.id) }
      }
      .pickerStyle(.segmented)
      if let own = students.ownTeams { ownTeams(own) }
      if let teams = students.teams {
        NavigationLink {
          TeamsView(form: form)
        } label: {
          ChosenLine(teams.title, teams.teams.isEmpty ? "" : "\(teams.teams.count { $0.at != nil })")
        }
      }
    } header: {
      Text(Labels.students)
    } footer: {
      FormNote(problem: form.problem(at: "students"), hint: students.names)
    }
  }

  /// Students make their own pairs or groups.
  @ViewBuilder private func ownTeams(_ own: Rules.OwnTeams) -> some View {
    Toggle(own.name, isOn: form.isOn(own.isOn, .ownGroups))
    if own.isOn {
      Toggle(Labels.ownPermission, isOn: form.isOn(own.needsPermission, .ownPermission))
      if !own.most.isEmpty {
        Stepper {
          LabeledContent(Labels.ownMost, value: own.most)
        } onIncrement: {
          form.did(.ownMostStep, "1")
        } onDecrement: {
          if !own.isLeast { form.did(.ownMostStep, "-1") }
        }
      }
    }
  }
}

/// A line for each student, ticked while the work is for them.
private struct ChooseStudents: View {
  let form: NewForm

  var body: some View {
    List {
      Section(form.shown.students.count) {
        ForEach(form.shown.students.people) { one in
          TickRow(isOn: one.isIn) {
            form.did(.student, one.id.rawValue)
          } label: {
            Text(one.name)
          }
        }
      }
    }
    .navigationTitle(Labels.chooseStudents)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .primaryAction) {
        let isAll = form.shown.students.people.allSatisfy(\.isIn)
        Button(isAll ? Labels.chooseNone : Labels.chooseAll) { form.did(isAll ? .nobody : .everyone) }
      }
    }
  }
}

/// The pairs or groups: dealt, or filled by each student's menu.
private struct TeamsView: View {
  let form: NewForm

  private var teams: Rules.TeamsShown? { form.shown.students.teams }

  var body: some View {
    List {
      if let teams {
        Section {
          Button(teams.deals, systemImage: "shuffle") { form.team(.deal) }
          Button(Labels.manual, systemImage: "hand.tap") { form.team(.byHand) }
          if let count = teams.groupCount {
            Stepper {
              LabeledContent(Labels.groupCount, value: "\(Int(count))")
            } onIncrement: {
              form.team(.more)
            } onDecrement: {
              form.team(.fewer)
            }
          }
        } footer: {
          FormNote(hint: teams.said.isEmpty ? teams.sizes : teams.said)
        }
        ForEach(teams.teams, id: \.name) { team in
          Section {
            ForEach(team.people) { member($0, of: team, in: teams) }
          } header: {
            LabeledContent(team.name, value: team.count)
          }
        }
      }
    }
    .navigationTitle(teams?.title ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      if teams?.said.isEmpty == false {
        ToolbarItem(placement: .primaryAction) { Button("Undo") { form.team(.undo) } }
      }
    }
  }

  private func member(_ one: Rules.PersonShown, of team: Rules.TeamShown, in teams: Rules.TeamsShown) -> some View {
    let made: [(at: Double?, name: String)] = teams.teams.map { ($0.at, $0.name) }
    let places = made.contains { $0.at == nil } ? made : made + [(nil, Labels.unassigned)]
    return Menu {
      Section(Labels.moveTo) {
        ForEach(places.filter { $0.at != team.at }, id: \.name) { place in
          Button(place.name) { form.team(.move, one.id.rawValue, to: place.at) }
        }
      }
    } label: {
      HStack {
        Text(one.name).foregroundStyle(Color.ink)
        Spacer()
        Image(systemName: "arrow.left.arrow.right").foregroundStyle(Color.action).accessibilityHidden(true)
      }
      .contentShape(.rect)
    }
  }
}
