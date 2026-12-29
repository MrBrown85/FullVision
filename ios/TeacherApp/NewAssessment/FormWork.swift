import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What students are asked to send, how long, how late, and what they get back.
struct FormWork: View {
  let work: Rules.WorkAskedShown
  let form: NewForm

  private static let symbols: [Door.WorkKind: String] = [
    .photos: "photo", .files: "doc", .writing: "pencil", .recording: "mic", .link: "link",
  ]

  var body: some View {
    Section {
      Toggle(Labels.asksWork, isOn: form.isOn(work.takes, .takes))
      if work.takes {
        ForEach(work.kinds) { kind in
          TickRow(isOn: kind.isOn) {
            form.did(.workKind, kind.id.rawValue)
          } label: {
            Label(kind.name, systemImage: Self.symbols[kind.id] ?? "doc")
          }
          .disabled(!kind.canChange)
        }
        if !work.minutes.isEmpty { length }
      }
    } header: {
      Text(Labels.studentWork)
    }
    if work.takes {
      Section {
        if work.hasLate {
          Toggle(Labels.takesLate, isOn: form.isOn(work.takesLate, .takesLate))
          if work.takesLate {
            FormDay(label: "Close Date", day: work.close, canClear: true, starts: form.shown.due) {
              form.did(.close, $0)
            }
          }
        }
        Toggle(Labels.showsFeedback, isOn: form.isOn(work.showsFeedback, .showsFeedback))
      } footer: {
        FormNote(problem: form.problem(at: "close"), hint: work.hasLate && work.takesLate ? work.closeTag : "")
      }
    }
  }

  @ViewBuilder private var length: some View {
    Stepper {
      LabeledContent(Labels.longest, value: work.minutes)
    } onIncrement: {
      form.did(.minutesStep, "1")
    } onDecrement: {
      if !work.isLeast { form.did(.minutesStep, "-1") }
    }
    if work.hasEach {
      Picker(
        Labels.longest,
        selection: Binding {
          work.isEach
        } set: {
          form.did(.minutesEach, $0)
        }
      ) {
        Text(Labels.inAll).tag(false)
        Text(Labels.eachStudent).tag(true)
      }
      .pickerStyle(.segmented)
    }
  }
}
