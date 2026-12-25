import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Students: the class list, with each student's details typed in place (features/class-settings/web/StudentsTab.tsx).
struct ClassStudentsTab: View {
  @Bindable var model: ClassStudentsModel
  @State private var list: ClassListFile
  @FocusState private var focus: ClassStudentsModel.Box?
  @FocusState private var isSearching: Bool
  @FocusState private var isOnAdd: Bool
  /// Columns of the table are out of sight to the right.
  @State private var hasMore = false

  init(model: ClassStudentsModel) {
    self.model = model
    _list = State(initialValue: ClassListFile(model.desk, model.classId))
  }

  var body: some View {
    Group {
      switch model.shown?.shows {
      case nil: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      case .notLoaded: NothingToShow(title: Labels.failed, tryAgain: model.tryAgain).frame(maxHeight: .infinity)
      case .addStudents:
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space3) {
            if model.isAdding { AddStudentForm(model: model) { model.isAdding = false } }
            ImportFirst(list: list, type: { model.isAdding = true }, done: { model.imported = $0 })
            WithdrawnPart(model: model)
          }
          .padding(.bottom, Look.space5)
        }
      case .table: table
      }
    }
    .reads(model.asked) { try await model.read() }
    .modifier(ChoosesClassList(list: list))
    .modifier(WithdrawsStudents(model: model))
    .onChange(of: focus) { left, now in
      if let left { model.boxes.leave(left) }
      if let now { model.entered(now) }
    }
  }

  private var table: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        TextField(Labels.findStudent, text: $model.find)
          .textFieldStyle(.search)
          .frame(width: 240)
          .focused($isSearching)
          .onExitCommand { model.find = "" }
          .focusedSceneValue(\.findStudents) { isSearching = true }
        if hasMore { Hint(Labels.scrollSideways) }
        if let note = model.shown?.note, !note.isEmpty {
          Text(note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        if model.shown?.canChange == true {
          Button(Labels.importRoster) { if list.read == nil { list.isOpen = true } else { list.isChoosing = true } }
          Button(Labels.addStudent) { model.isAdding = true }.buttonStyle(.main).focused($isOnAdd)
        }
      }
      if model.isAdding {
        AddStudentForm(model: model) {
          model.isAdding = false
          toButton { isOnAdd = true }
        }
      }
      if let done = model.imported { ImportDonePanel(model: model, done: done) }
      if list.isOpen || list.read != nil { ImportAgain(list: list) { model.imported = $0 } }
      if let shown = model.shown, list.review == nil {
        StudentsTable(model: model, shown: shown, focus: $focus, hasMore: $hasMore)
        ScrollView { WithdrawnPart(model: model) }
          .frame(maxHeight: model.withdrawn.isEmpty ? 0 : 170)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
  }
}

/// The class list. Every box saves as it is left. It scrolls sideways where it doesn't fit; its headings and the two names
/// stay.
private struct StudentsTable: View {
  let model: ClassStudentsModel
  let shown: Rules.StudentsTab
  let focus: FocusState<ClassStudentsModel.Box?>.Binding
  @Binding var hasMore: Bool

  fileprivate static let given: CGFloat = 220
  fileprivate static let ell: CGFloat = 48
  fileprivate static let more: CGFloat = 60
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
    return boxes + Self.given + 2 * Self.gap + Self.ell + Self.more + 2 * Look.space3
  }

  var body: some View {
    GeometryReader { room in
      let width = max(least, room.size.width)
      ScrollView([.horizontal, .vertical]) {
        LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
          Section {
            ForEach(model.rows, id: \.key) { row in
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
      .onScrollGeometryChange(for: Bool.self) {
        $0.contentOffset.x + $0.containerSize.width < $0.contentSize.width - 1
      } action: {
        hasMore = $1
      }
      .overlay(alignment: .trailing) {
        if hasMore {
          LinearGradient(colors: [Look.surface.opacity(0), Look.surface], startPoint: .leading, endPoint: .trailing)
            .frame(width: 28)
            .allowsHitTesting(false)
        }
      }
    }
    .modifier(Paper())
    .padding(.bottom, Look.space4)
  }

  private var headings: some View {
    HStack(spacing: Self.gap) {
      HStack(spacing: Self.gap) { ForEach(model.columns.filter(\.isName), content: heading) }.modifier(Stays())
      ForEach(model.columns.filter { !$0.isName }, content: heading)
      Text(Labels.designations).frame(minWidth: Self.given, maxWidth: .infinity, alignment: .leading)
      Text(Labels.ell).frame(width: Self.ell)
      Color.clear.frame(width: Self.more, height: 1)
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space3)
    .frame(height: 34)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 1) }
  }

  private func heading(_ column: Rules.StudentBox) -> some View {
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
        .buttonStyle(.bare)
        .accessibilityAddTraits(model.order == sort ? .isSelected : [])
      } else {
        Text(column.head)
      }
    }
    .frame(width: Self.width(column.id), alignment: .leading)
  }
}

extension Rules.StudentBox {
  fileprivate var isName: Bool { id == .lastName || id == .firstName }
}

/// The names, which stay at the left as the rest scrolls under them.
private struct Stays: ViewModifier {
  func body(content: Content) -> some View {
    content
      .background { Look.surface.padding(.horizontal, -Look.space3) }
      .visualEffect { names, place in
        names.offset(x: max(0, Look.space3 - place.frame(in: .scrollView).minX))
      }
      .zIndex(1)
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
        HStack(spacing: StudentsTable.gap) {
          ForEach(model.columns.filter(\.isName)) { box($0).frame(width: StudentsTable.width($0.id)) }
        }
        .modifier(Stays())
        ForEach(model.columns.filter { !$0.isName }) { box($0).frame(width: StudentsTable.width($0.id)) }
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
        .toggleStyle(.houseTick)
        .accessibilityLabel("\(Labels.englishLearner), \(row.fullName)")
        .frame(width: StudentsTable.ell)
        HStack(spacing: Look.space1) {
          if model.isNew(row) {
            Text(Rules.ClassSettingsImportLabels.isNew)
              .font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.link)
          }
          HouseMenu {
            Button(Labels.openStudentPage) { model.open(row) }
            Button(Labels.withdraw) { model.askToWithdraw(row) }
          } label: {
            Image(systemName: "ellipsis")
          }
          .menuKind(.quiet)
          .menuIndicator(.hidden)
          .fixedSize()
          .accessibilityLabel("\(Labels.moreFor) \(row.fullName)")
        }
        .frame(width: StudentsTable.more, alignment: .trailing)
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
    let isWrong = !model.boxes.problem(in: box, saved: saved).isEmpty || model.refusedNow == box
    return TextField(column.head, text: model.boxes.binding(to: box, saved: saved), prompt: prompt(column.id))
      .labelsHidden()
      .textFieldStyle(.house)
      .textInputSuggestions {
        if column.id == .pronouns { ForEach(model.pronouns, id: \.self) { Text($0).textInputCompletion($0) } }
      }
      .overlay { if isWrong { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.danger) } }
      .focused(focus, equals: box)
      // Return goes on to the next student, and so do ↓ and ↑, but not in a date.
      .onSubmit {
        model.boxes.leave(box)
        step(from: box, by: 1)
      }
      .onKeyPress(keys: [.upArrow, .downArrow]) { press in
        // While pronouns are typed the arrows are for what is suggested.
        let isTyped = model.boxes.text(in: box, saved: saved) != saved
        guard column.id != .born, !(column.id == .pronouns && isTyped) else { return .ignored }
        step(from: box, by: press.key == .upArrow ? -1 : 1)
        return .handled
      }
      .onExitCommand {
        model.boxes.putBack(box)
        focus.wrappedValue = nil
      }
      .accessibilityLabel("\(column.says), \(row.fullName)")
  }

  private func step(from box: ClassStudentsModel.Box, by: Int) {
    if let next = model.next(to: box, by: by) { focus.wrappedValue = next }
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
        .buttonStyle(.bare)
        .help("\(each.code) — \(each.name)")
        .accessibilityLabel("\(Labels.remove) \(each.code) \(each.name)")
      }
      if cell?.needsIep == true { Chip(words: Labels.iep, ink: Look.link, fill: Look.activeLight) }
      if cell?.isModified == true { Chip(words: Labels.modified, ink: Look.noticeText, fill: Look.noticeBg) }
      HouseMenu {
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

/// Asks before a student is withdrawn, and offers Undo after.
private struct WithdrawsStudents: ViewModifier {
  let model: ClassStudentsModel

  func body(content: Content) -> some View {
    let isAsking = Binding {
      model.leaving != nil
    } set: {
      if !$0 { model.leaving = nil }
    }
    content
      .alert(model.leaving?.asks.title ?? "", isPresented: isAsking, presenting: model.leaving) { leaving in
        Button(leaving.asks.yes) { model.withdraw(leaving.row) }
        Button(Labels.cancel, role: .cancel) {}
      } message: {
        Text($0.asks.words.joined(separator: "\n"))
      }
      .overlay(alignment: .bottom) {
        if let left = model.left {
          UndoMessage(words: left.says) { model.reenrol(left.id) }
            .task(id: left.id) {
              try? await Task.sleep(for: .seconds(10))
              if !Task.isCancelled { model.forgetLeft() }
            }
        }
      }
  }
}
