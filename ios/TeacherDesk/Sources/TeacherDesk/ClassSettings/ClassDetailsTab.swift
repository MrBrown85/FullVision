import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Details. Each part saves as the teacher leaves it (features/class-settings/web/DetailsTab.tsx).
struct ClassDetailsTab: View {
  let details: Door.ClassDetails
  let model: ClassSettingsModel
  @FocusState private var focus: Door.TypedDetail?

  var body: some View {
    SettingsCard(title: Labels.classDetails) {
      LazyVGrid(
        columns: [GridItem(.adaptive(minimum: 280), spacing: Look.space6, alignment: .topLeading)],
        alignment: .leading, spacing: Look.space4
      ) {
        box(Labels.className, .name)
        box(Labels.gradeLevel, .grade, example: Labels.gradeLevelExample)
        VStack(alignment: .leading, spacing: Look.space2) {
          name(Labels.block)
          Picker(Labels.block, selection: block) { ForEach(model.blocks) { Text($0.name).tag($0.id) } }
            .pickerStyle(.segmented).labelsHidden().fixedSize()
        }
        box(Labels.otherBlock, .block, example: Labels.otherBlockExample)
      }
      box(Labels.description, .description, example: Labels.descriptionExample, lines: 2)
      box(Labels.lateWork, .lateWork, example: Labels.lateWorkExample, hint: Labels.lateWorkHint, lines: 2)
    }
    .frame(maxWidth: 900)
    .frame(maxWidth: .infinity, alignment: .leading)
    .disabled(!model.mayChange)
    // Every box but the one typed in: a quick move through two tells only of the last.
    .onChange(of: focus) {
      for box in [Door.TypedDetail.name, .grade, .block, .description, .lateWork] where box != focus {
        model.boxes.leave(box)
      }
    }
    .onDisappear { Task { await model.boxes.finish() } }
    .modifier(AsksAboutGrades(model: model))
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

  private func name(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.text2).accessibilityHidden(true)
  }

  private func box(
    _ label: String, _ detail: Door.TypedDetail, example: String = "", hint: String = "", lines: Int = 1
  ) -> some View {
    let saved = model.saved(detail)
    let problem = model.boxes.problem(in: detail, saved: saved)
    return VStack(alignment: .leading, spacing: 5) {
      name(label)
      TextField(
        label, text: model.boxes.binding(to: detail, saved: saved),
        prompt: Text(example).foregroundStyle(Look.text3), axis: lines > 1 ? .vertical : .horizontal
      )
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .controlSize(.large)
      .font(.system(size: Look.textMd))
      .accessibilityLabel(label)
      .lineLimit(lines > 1 ? lines...6 : 1...1)
      .focused($focus, equals: detail)
      .onSubmit { model.boxes.leave(detail) }
      .onExitCommand {
        model.boxes.putBack(detail)
        focus = nil
      }
      if !problem.isEmpty {
        Text(problem).font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.score1Text)
      } else if !hint.isEmpty {
        Hint(hint)
      }
    }
    .spoken(problem.isEmpty ? nil : problem)
  }
}

/// A new grade level can change how a % rounds, and so a grade: it is saved only on yes (model/details.ts, askGradeLevel).
private struct AsksAboutGrades: ViewModifier {
  let model: ClassSettingsModel

  func body(content: Content) -> some View {
    let isAsking = Binding {
      model.askingGrade != nil
    } set: {
      if !$0 { model.askingGrade = nil }
    }
    content.alert(model.askingGrade?.asks.title ?? "", isPresented: isAsking, presenting: model.askingGrade) { asking in
      Button(asking.asks.yes) { model.changeGrade(to: asking.typed) }
      Button(Labels.cancel, role: .cancel) {}
    } message: {
      Text($0.asks.words.joined(separator: "\n"))
    }
  }
}
