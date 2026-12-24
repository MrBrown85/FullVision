import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Students: the class list, with each student's details typed in place (features/class-settings/web/StudentsTab.tsx).
struct ClassStudentsTab: View {
  @Bindable var model: ClassStudentsModel
  let today: URL
  @State private var list = ClassListFile()
  @FocusState private var focus: ClassStudentsModel.Box?
  @FocusState private var isSearching: Bool

  var body: some View {
    Group {
      switch model.shown?.shows {
      case nil: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      case .notLoaded: NothingToShow(title: Labels.failed, tryAgain: model.tryAgain).frame(maxHeight: .infinity)
      case .addStudents: ScrollView { ImportFirst(list: list, today: today).padding(.bottom, Look.space5) }
      case .table: table
      }
    }
    .reads(model.asked) { try await model.read() }
    .modifier(ChoosesClassList(list: list, rules: model.desk.door.rules))
    .onChange(of: focus) { left, now in
      if let left { model.boxes.leave(left) }
      if let now { model.entered(now) }
    }
  }

  private var table: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        TextField(Labels.findStudent, text: $model.find)
          .textFieldStyle(.roundedBorder)
          .frame(width: 240)
          .focused($isSearching)
          .onExitCommand { model.find = "" }
          .focusedSceneValue(\.findStudents) { isSearching = true }
        if let note = model.shown?.note, !note.isEmpty {
          Text(note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        if model.shown?.canChange == true {
          Button(Labels.importRoster) { if list.read == nil { list.isOpen = true } else { list.isChoosing = true } }
          Link(Labels.addStudent, destination: today).buttonStyle(.borderedProminent)
        }
      }
      if list.isOpen || list.read != nil { ImportAgain(list: list, today: today) }
      if let shown = model.shown { StudentsTable(model: model, shown: shown, focus: $focus) }
    }
  }
}

/// The class list. Every box saves as it is left. It scrolls sideways where it doesn't fit, and its headings stay.
private struct StudentsTable: View {
  let model: ClassStudentsModel
  let shown: Rules.StudentsTabShown
  let focus: FocusState<ClassStudentsModel.Box?>.Binding

  fileprivate static let given: CGFloat = 220
  fileprivate static let ell: CGFloat = 48
  fileprivate static let gap: CGFloat = 8

  fileprivate static func width(_ detail: Door.StudentDetail) -> CGFloat {
    switch detail {
    case .lastName: 150
    case .firstName: 140
    case .preferred, .pronouns: 110
    case .number: 120
    case .born: 125
    }
  }

  private var least: CGFloat {
    let boxes = model.columns.map { Self.width($0.id) + Self.gap }.reduce(0, +)
    return boxes + Self.given + Self.gap + Self.ell + 2 * Look.space3
  }

  var body: some View {
    GeometryReader { room in
      let width = max(least, room.size.width)
      ScrollView([.horizontal, .vertical]) {
        LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
          Section {
            ForEach(shown.rows, id: \.key) { row in
              StudentLine(model: model, row: row, canChange: shown.canChange, focus: focus)
              Divider()
            }
            if !shown.says.isEmpty {
              Text(shown.says)
                .foregroundStyle(Look.text2)
                .padding(Look.space6)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
          } header: {
            headings
          }
        }
        .frame(width: width, alignment: .leading)
        .frame(minHeight: room.size.height, alignment: .top)
      }
    }
    .modifier(Paper())
    .padding(.bottom, Look.space4)
  }

  private var headings: some View {
    HStack(spacing: Self.gap) {
      ForEach(model.columns) { column in
        Group {
          if let sort = Door.StudentSort(rawValue: column.id.rawValue) {
            Button {
              model.order = sort
            } label: {
              HStack(spacing: Look.space1) {
                Text(column.head)
                Image(systemName: "chevron.up").imageScale(.small).opacity(model.order == sort ? 1 : 0)
              }
              .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(model.order == sort ? .isSelected : [])
          } else {
            Text(column.head)
          }
        }
        .frame(width: Self.width(column.id), alignment: .leading)
      }
      Text(Labels.designations).frame(minWidth: Self.given, maxWidth: .infinity, alignment: .leading)
      Text(Labels.ell).frame(width: Self.ell)
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space3)
    .frame(height: 34)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 1) }
  }
}

private struct StudentLine: View {
  let model: ClassStudentsModel
  let row: Door.StudentRow
  let canChange: Bool
  let focus: FocusState<ClassStudentsModel.Box?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: StudentsTable.gap) {
        ForEach(model.columns) { box($0).frame(width: StudentsTable.width($0.id)) }
        given.frame(minWidth: StudentsTable.given, maxWidth: .infinity, alignment: .leading)
        Toggle(
          Labels.englishLearner,
          isOn: Binding {
            row.ell
          } set: {
            model.give("ELL", $0, to: row)
          }
        )
        .labelsHidden()
        .accessibilityLabel("\(Labels.englishLearner), \(row.fullName)")
        .frame(width: StudentsTable.ell)
      }
      if let words = model.says[row.key], !words.isEmpty {
        Text(words).font(.callout).foregroundStyle(Look.danger).spoken(words)
      }
    }
    .disabled(!canChange)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 5)
  }

  private func box(_ column: Rules.StudentBox) -> some View {
    let (box, saved) = (ClassStudentsModel.Box(row: row.key, detail: column.id), row.saved(column.id))
    let isWrong = !model.boxes.problem(in: box, saved: saved).isEmpty
    return TextField(column.head, text: model.boxes.binding(to: box, saved: saved), prompt: prompt(column.id))
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .textInputSuggestions {
        if column.id == .pronouns { ForEach(model.pronouns, id: \.self) { Text($0).textInputCompletion($0) } }
      }
      .overlay { if isWrong { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.danger) } }
      .focused(focus, equals: box)
      .onSubmit { model.boxes.leave(box) }
      .onExitCommand {
        model.boxes.putBack(box)
        focus.wrappedValue = nil
      }
      .accessibilityLabel("\(column.says), \(row.fullName)")
  }

  private func prompt(_ detail: Door.StudentDetail) -> Text? {
    switch detail {
    case .preferred: Text("—")
    case .born: Text("YYYY-MM-DD")
    default: nil
    }
  }

  /// A chip each, which a press takes away, and + for the ones they don't have.
  private var given: some View {
    let cell = model.designations[row.key]
    return Wrapping(across: 6, down: Look.space1) {
      ForEach(row.designations, id: \.code) { each in
        Button {
          model.give(each.code, false, to: row)
        } label: {
          HStack(spacing: Look.space1) {
            Text(each.code).bold()
            Text(each.name).lineLimit(1).frame(maxWidth: 110)
            Image(systemName: "xmark").imageScale(.small)
          }
          .font(.system(size: Look.textXs))
          .fixedSize()
          .padding(.horizontal, Look.space2)
          .frame(height: 22)
          .background(Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
        }
        .buttonStyle(.plain)
        .help("\(each.code) — \(each.name)")
        .accessibilityLabel("\(Labels.remove) \(each.code) \(each.name)")
      }
      if cell?.needsIep == true { Chip(words: Labels.iep, ink: Look.link, fill: Look.activeLight) }
      if cell?.isModified == true { Chip(words: Labels.modified, ink: Look.noticeText, fill: Look.noticeBg) }
      Menu {
        ForEach(cell?.others ?? [], id: \.code) { each in
          Button("\(each.code) \(each.name)") { model.give(each.code, true, to: row) }
        }
      } label: {
        Image(systemName: "plus")
      }
      .menuIndicator(.hidden)
      .controlSize(.small)
      .fixedSize()
      .accessibilityLabel("\(Labels.addDesignation), \(row.fullName)")
    }
  }
}
