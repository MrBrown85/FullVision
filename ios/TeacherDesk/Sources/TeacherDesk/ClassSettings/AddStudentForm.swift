import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Add Student's form, over the table. Return, or Save and Add Another, keeps it open for the next one
/// (features/class-settings/web/AddStudentForm.tsx).
struct AddStudentForm: View {
  let model: ClassStudentsModel
  let close: () -> Void
  @State private var typed = Self.nobody
  @State private var said = ""
  @State private var problem = ""
  @State private var codes: [Door.Designation] = []
  /// One save at a time, so two quick ones never add a student twice.
  @State private var isSaving = false
  @State private var keys = KeysOnTheWay()
  @FocusState private var focus: Door.StudentDetail?

  private static let nobody = Door.NewStudent(
    firstName: "", lastName: "", preferred: "", pronouns: "", number: "", born: "", codes: [])

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Grid(alignment: .leading, horizontalSpacing: Look.space4, verticalSpacing: Look.space2) {
        let boxes = boxes
        ForEach(Array(stride(from: 0, to: boxes.count, by: 3)), id: \.self) { at in
          GridRow { ForEach(boxes[at..<min(at + 3, boxes.count)]) { box($0) } }
        }
      }
      Text(Labels.designations).bold()
      Wrapping(across: Look.space4, down: Look.space1) {
        ForEach(codes, id: \.code) { tick($0.code, "\(Text($0.code).bold()) \($0.name)") }
      }
      Text(Labels.languageSupport).bold()
      tick("ELL", "\(Text("ELL").bold()) \(Labels.englishLearner)")
      HStack(spacing: Look.space2) {
        Text(said).foregroundStyle(Look.text2).spoken(said)
        Spacer(minLength: 0)
        Button(Labels.cancel, action: close)
        Button(Labels.saveAndAdd) { save(another: true) }.buttonStyle(.tinted)
        Button(Labels.save) { save(another: false) }.buttonStyle(.main)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
    .modifier(Paper())
    .onExitCommand(perform: close)
    .background(WindowFound { keys.window = $0 })
    .task { await takeKeyboard() }
    .onDisappear { keys.stay() }
    .task { codes = (try? await model.desk.door.readDesignations()) ?? [] }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.addStudent)
  }

  /// SwiftUI drops a request for a box it hasn't drawn yet, so it is asked again until the keyboard is in one.
  private func takeKeyboard() async {
    for _ in 0..<20 where focus == nil {
      focus = .firstName
      guard (try? await Task.sleep(for: .milliseconds(50))) != nil else { return }
    }
  }

  /// First Name first: it is the one that is needed.
  private var boxes: [Rules.StudentBox] {
    model.columns.filter { $0.id == .firstName } + model.columns.filter { $0.id != .firstName }
  }

  private func box(_ box: Rules.StudentBox) -> some View {
    let isWrong = box.id == .firstName && !problem.isEmpty
    return VStack(alignment: .leading, spacing: 2) {
      Text(box.says).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      TextField(box.says, text: bound(box.id), prompt: prompt(box.id))
        .labelsHidden()
        .textFieldStyle(.house)
        .accessibilityLabel(box.says)
        .textInputSuggestions {
          if box.id == .pronouns { ForEach(model.pronouns, id: \.self) { Text($0).textInputCompletion($0) } }
        }
        .overlay { if isWrong { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.danger) } }
        .focused($focus, equals: box.id)
        .onSubmit { save(another: true) }.buttonStyle(.tinted)
      if isWrong {
        Text(problem).font(.system(size: Look.textSm)).foregroundStyle(Look.danger).spoken(problem)
      }
    }
    .frame(maxWidth: .infinity, alignment: .topLeading)
  }

  private func prompt(_ detail: Door.StudentDetail) -> Text? { detail == .born ? Text("YYYY-MM-DD") : nil }

  private func bound(_ detail: Door.StudentDetail) -> Binding<String> {
    let part: WritableKeyPath<Door.NewStudent, String> =
      switch detail {
      case .firstName: \.firstName
      case .lastName: \.lastName
      case .preferred: \.preferred
      case .pronouns: \.pronouns
      case .number: \.number
      case .born: \.born
      }
    return Binding {
      typed[keyPath: part]
    } set: {
      typed[keyPath: part] = $0
      problem = ""
    }
  }

  private func tick(_ code: String, _ name: Text) -> some View {
    Toggle(
      isOn: Binding {
        typed.codes.contains(code)
      } set: { _ in
        typed.codes.toggle(code)
      }
    ) { name }
    .toggleStyle(.houseTick)
  }

  private func tick(_ code: String, _ name: LocalizedStringKey) -> some View { tick(code, Text(name)) }

  private func save(another: Bool) {
    guard !isSaving else { return }
    let born = typed.born.trimmingCharacters(in: .whitespaces)
    guard born.isEmpty || ClassStudentsModel.isDay(born) else { return focus = .born }
    isSaving = true
    let (door, student, was) = (model.desk.door, typed, focus)
    keys.leave()
    Task {
      defer { isSaving = false }
      do {
        if let why = try await door.addStudent(model.classId, typed: student) {
          problem = why == .blankFirstName ? Labels.needsFirstName : Labels.cantChange
          keys.stay()
          return focus = .firstName
        }
      } catch {
        keys.stay()
        return problem = Labels.notSaved
      }
      guard another else { return close() }
      said = (try? await door.rules.addedSays(student)) ?? ""
      typed = Self.nobody
      keys.go {
        focus = .firstName
      } isThere: {
        focus == .firstName && keys.isInEmptyBox && (was == .firstName || keys.hasMoved)
      }
    }
  }
}
