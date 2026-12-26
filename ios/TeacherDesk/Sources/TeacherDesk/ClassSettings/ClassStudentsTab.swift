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
  /// Wide until it is known, as it nearly always is.
  @State private var width = CGFloat.infinity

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

  /// Over the table. The buttons go under the search where there is no room beside it.
  private var top: some View {
    let isNarrow = width < 640
    let layout =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space2))
      : AnyLayout(HStackLayout(spacing: Look.space3))
    return layout {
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
      }
      if !isNarrow { Spacer(minLength: 0) }
      if model.shown?.canChange == true {
        HStack(spacing: Look.space3) {
          Button(Labels.importRoster) { if list.read == nil { list.isOpen = true } else { list.isChoosing = true } }
            .buttonStyle(.tinted)
          Button(Labels.addStudent) { model.isAdding = true }.buttonStyle(.main).focused($isOnAdd)
        }
      }
    }
    .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
  }

  private var table: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      top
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
      .asks(model.leaving?.asks.title ?? "", isPresented: isAsking, presenting: model.leaving) { leaving in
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
