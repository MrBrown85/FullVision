import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Edit Student while it is open: what is typed, over what was on file.
@MainActor @Observable
final class StudentEdited: Identifiable {
  let studentId: Door.StudentId
  let choices: Rules.EditStudent
  /// "Ana".
  let name: String
  var typed: Rules.DetailsTyped { didSet { if typed != oldValue { problem = nil } } }
  private(set) var problem: Door.StudentRefusal?
  /// Cancel and Save close it, and have nothing to take back.
  private(set) var isDone = false

  init(_ studentId: Door.StudentId, _ choices: Rules.EditStudent, name: String) {
    (self.studentId, self.choices, self.name, typed) = (studentId, choices, name, choices.details)
  }

  var isChanged: Bool { typed != choices.details }

  func cancel() { isDone = true }

  func save(_ classId: Door.ClassId, _ desk: Desk) async {
    do {
      problem = try await desk.door.rules.detailsSaved(
        classId, studentId: studentId, typed: typed, from: choices.details)
      isDone = problem == nil
    } catch { problem = .notSaved }
  }
}

/// Every detail of a student, in one box (features/student/web/EditStudent.tsx). Return saves, and Escape puts it away.
struct EditStudentSheet: View {
  @Bindable var edited: StudentEdited
  let classId: Door.ClassId
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @FocusState private var isInFirst: Bool

  private static let day = Date.ISO8601FormatStyle(timeZone: .current).year().month().day()

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        PartTitle(Labels.editStudent)
        Text(edited.name).foregroundStyle(Look.text2)
        Spacer()
      }
      .padding(Look.space4)
      Divider()
      ScrollView {
        HStack(alignment: .top, spacing: Look.space6) {
          VStack(alignment: .leading, spacing: Look.space3) {
            fields
            PartTitle(Labels.languageSupport, size: Look.textMd, level: .h3)
            ForEach(edited.choices.supports, id: \.code) { code($0) }
          }
          .frame(maxWidth: .infinity, alignment: .topLeading)
          VStack(alignment: .leading, spacing: 6) {
            PartTitle(Labels.designations, size: Look.textMd, level: .h3)
            Text(Labels.designationsHint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            ForEach(edited.choices.designations, id: \.code) { code($0) }
          }
          .frame(maxWidth: .infinity, alignment: .topLeading)
        }
        .padding(Look.space4)
      }
      Divider()
      HStack {
        if let problem = edited.problem, problem != .blankFirstName {
          Text(Labels.notSaved).foregroundStyle(Look.danger)
        }
        Spacer()
        Button(Shared.cancel) {
          edited.cancel()
          dismiss()
        }
        Button(Labels.save) { save() }.keyboardShortcut(.defaultAction)
      }
      .padding(Look.space4)
    }
    .frame(width: 720, height: 620)
    .foregroundStyle(Look.text)
    // Escape: with changes in it, the page offers to bring it back.
    .onExitCommand { dismiss() }
    .onAppear { isInFirst = true }
    .spoken(edited.problem.map { $0 == .blankFirstName ? Labels.enterFirstName : Labels.notSaved })
  }

  private func save() {
    Task {
      await edited.save(classId, desk)
      if edited.isDone { dismiss() } else if edited.problem == .blankFirstName { isInFirst = true }
    }
  }

  @ViewBuilder private var fields: some View {
    let isBlank = edited.problem == .blankFirstName
    PartTitle(Labels.name, size: Look.textMd, level: .h3)
    VStack(alignment: .leading, spacing: Look.space1) {
      field(Labels.firstName, $edited.typed.firstName)
        .focused($isInFirst)
        .overlay(alignment: .bottom) {
          if isBlank { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.danger).frame(height: 24) }
        }
      if isBlank { Text(Labels.enterFirstName).font(.system(size: Look.textSm)).foregroundStyle(Look.danger) }
    }
    field(Labels.lastName, $edited.typed.lastName)
    HStack(alignment: .top, spacing: Look.space3) {
      field(Labels.preferredName, $edited.typed.preferred)
      VStack(alignment: .leading, spacing: Look.space1) {
        label(Labels.pronouns)
        Picker(Labels.pronouns, selection: $edited.typed.pronouns) {
          Text(Labels.notSet).tag("")
          ForEach(edited.choices.pronouns, id: \.self) { Text($0).tag($0) }
        }
        .labelsHidden()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    PartTitle(Labels.schoolRecord, size: Look.textMd, level: .h3)
    HStack(alignment: .top, spacing: Look.space3) {
      field(Labels.studentNumber, $edited.typed.number)
      birthday
    }
  }

  /// Unticked, there is none on file.
  private var birthday: some View {
    let day = try? Self.day.parse(edited.typed.born)
    return VStack(alignment: .leading, spacing: Look.space1) {
      Toggle(
        isOn: Binding {
          day != nil
        } set: { isSet in
          edited.typed.born = isSet ? Date.now.formatted(Self.day) : ""
        }
      ) { label(Labels.dateOfBirth) }
      .toggleStyle(.checkbox)
      if let day {
        DatePicker(
          Labels.dateOfBirth,
          selection: Binding {
            day
          } set: {
            edited.typed.born = $0.formatted(Self.day)
          }, displayedComponents: .date
        )
        .labelsHidden()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func label(_ words: String) -> some View { Text(words).font(.system(size: Look.textSm, weight: .semibold)) }

  private func field(_ name: String, _ text: Binding<String>) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      label(name).accessibilityHidden(true)
      TextField(name, text: text).labelsHidden().textFieldStyle(.roundedBorder)
    }
  }

  /// A row, blue once it is given.
  private func code(_ code: Door.GivenCode) -> some View {
    let isOn = edited.typed.codes.contains(code.code)
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    return Button {
      if isOn { edited.typed.codes.removeAll { $0 == code.code } } else { edited.typed.codes.append(code.code) }
    } label: {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Text(code.code).bold().frame(minWidth: 32, alignment: .leading)
        Text(code.name).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(isOn ? Look.link : Look.text)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, 6)
      .background(isOn ? Look.activeLight : .clear, in: shape)
      .overlay { shape.strokeBorder(isOn ? Look.active : Look.border) }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .help(code.about)
    .accessibilityLabel("\(code.code) \(code.name)")
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
