import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Details. Each part saves as the teacher leaves it (features/class-settings/web/DetailsTab.tsx).
struct ClassDetailsTab: View {
  let details: Door.ClassDetails
  let model: ClassSettingsModel
  @FocusState private var focus: Door.TypedDetail?

  var body: some View {
    Form {
      Section(Labels.classDetails) {
        box(Labels.className, .name)
        LabeledContent(Labels.gradeLevel) {
          HStack(spacing: Look.space3) {
            Text(details.grade.isEmpty ? Labels.none : details.grade)
            Link(Labels.changeInToday, destination: Today.classSettings(details.id, tab: "details"))
              .foregroundStyle(Look.link)
          }
        }
        Picker(Labels.block, selection: block) { ForEach(model.blocks) { Text($0.name).tag($0.id) } }
          .pickerStyle(.segmented)
        box(Labels.otherBlock, .block, example: Labels.otherBlockExample)
        box(Labels.description, .description, example: Labels.descriptionExample, lines: 2)
        box(Labels.lateWork, .lateWork, example: Labels.lateWorkExample, hint: Labels.lateWorkHint, lines: 2)
      }
    }
    .formStyle(.grouped)
    .scrollDisabled(true)
    .frame(maxWidth: 760)
    .disabled(!model.mayChange)
    .onChange(of: focus) { left, _ in if let left { model.boxes.leave(left) } }
    .onChange(of: model.boxes.refused) { if let box = model.boxes.refused { focus = box } }
  }

  /// One press on a choice saves it. A block typed beside them is none of them.
  private var block: Binding<String> {
    Binding {
      model.boxes.text(in: .block, saved: model.otherBlock).isEmpty ? model.blockOn : model.otherBlock
    } set: {
      model.pick(block: $0)
    }
  }

  private func box(
    _ label: String, _ detail: Door.TypedDetail, example: String = "", hint: String = "", lines: Int = 1
  ) -> some View {
    let saved = model.saved(detail)
    let problem = model.boxes.problem(in: detail, saved: saved)
    return VStack(alignment: .leading, spacing: Look.space1) {
      TextField(
        label, text: model.boxes.binding(to: detail, saved: saved),
        prompt: Text(example).foregroundStyle(Look.text3), axis: lines > 1 ? .vertical : .horizontal
      )
      .lineLimit(lines > 1 ? lines...6 : 1...1)
      .focused($focus, equals: detail)
      .onSubmit { model.boxes.leave(detail) }
      .onExitCommand {
        model.boxes.putBack(detail)
        focus = nil
      }
      if !problem.isEmpty {
        Text(problem).font(.callout).foregroundStyle(Look.danger)
      } else if !hint.isEmpty {
        Text(hint).font(.callout).foregroundStyle(Look.text2)
      }
    }
    .spoken(problem.isEmpty ? nil : problem)
  }
}
