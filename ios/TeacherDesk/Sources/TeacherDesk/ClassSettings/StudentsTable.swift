import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The class list. Every box saves as it is left. It scrolls sideways where it doesn't fit; its headings and the two names
/// stay.
struct StudentsTable: View {
  let model: ClassStudentsModel
  let shown: Rules.StudentsTab
  let focus: FocusState<ClassStudentsModel.Box?>.Binding
  @Binding var hasMore: Bool
  @State private var keys = ClassListKeyboard()

  static let given: CGFloat = 160
  static let ell: CGFloat = 48
  static let more: CGFloat = 44
  static let gap: CGFloat = 12

  static func width(_ detail: Door.StudentDetail) -> CGFloat {
    switch detail {
    case .lastName: 150
    case .firstName: 140
    case .preferred: 100
    case .pronouns: 110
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
      ScrollViewReader { list in
        ScrollView([.horizontal, .vertical]) {
          LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
            Section {
              ForEach(Array(model.rows.enumerated()), id: \.element.key) { at, row in
                StudentLine(
                  model: model, row: row, canChange: shown.canChange, isEven: at % 2 == 1, focus: focus, keys: keys)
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
        .onAppear { keys.list = list }
      }
      .overlay(alignment: .trailing) {
        LinearGradient(colors: [Look.surface.opacity(0), Look.surface], startPoint: .leading, endPoint: .trailing)
          .frame(width: 48)
          .opacity(hasMore ? 1 : 0)
          .animation(.easeInOut(duration: Look.durationMicro), value: hasMore)
          .allowsHitTesting(false)
      }
    }
    .background(Look.surface)
    .clipShape(.rect(cornerRadius: Look.radiusXl))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusXl).strokeBorder(Look.dividerSubtle) }
    .shadow(color: .black.opacity(0.08), radius: 1.5, y: 1)
    .padding(.bottom, Look.space4)
    .background(WindowFound { keys.window = $0 })
    .onChange(of: focus.wrappedValue) { if let now = $1 { keys.came(to: now, focus) } }
    .onDisappear { keys.stay() }
  }

  private var headings: some View {
    HStack(spacing: Self.gap) {
      HStack(spacing: Self.gap) { ForEach(model.columns.filter(\.isName), content: heading) }.modifier(
        Stays(fill: Look.bg))
      ForEach(model.columns.filter { !$0.isName }, content: heading)
      Text(Labels.designations).frame(minWidth: Self.given, maxWidth: .infinity, alignment: .leading)
      Text(Labels.ell).frame(width: Self.ell)
      Color.clear.frame(width: Self.more, height: 1)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space3)
    .frame(height: 40)
    .background(Look.bg)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }

  private func heading(_ column: Rules.StudentBox) -> some View {
    Group {
      if let sort = Door.StudentSort(rawValue: column.id.rawValue) {
        Button {
          model.order = sort
        } label: {
          HStack(spacing: Look.space1) {
            Text(column.head)
            if model.order == sort { Text("↑").accessibilityHidden(true) }
          }
          .foregroundStyle(model.order == sort ? Look.text : Look.text2)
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
private struct Stays<Fill: View>: ViewModifier {
  let fill: Fill

  func body(content: Content) -> some View {
    content
      .frame(maxHeight: .infinity)
      .background { fill.padding(.leading, -Look.space3) }
      // Its edge, over what goes under it.
      .overlay(alignment: .trailing) {
        LinearGradient(colors: [Look.dividerHeavy, .clear], startPoint: .leading, endPoint: .trailing)
          .frame(width: 5).opacity(0.5).offset(x: 5).allowsHitTesting(false)
      }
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
  let isEven: Bool
  let focus: FocusState<ClassStudentsModel.Box?>.Binding
  let keys: ClassListKeyboard
  @State private var isOver = false

  /// Every second row is a little darker, and one pointed at or typed in is tinted.
  private var fill: some View {
    ZStack {
      isEven ? Look.bg : Look.surface
      if isOver || focus.wrappedValue?.row == row.key { Look.focusBannerBg }
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: StudentsTable.gap) {
        HStack(spacing: StudentsTable.gap) {
          ForEach(model.columns.filter(\.isName)) { column in
            HStack(spacing: Look.space2) {
              if column.id == .lastName, model.isNew(row) { New() }
              box(column)
            }
            .frame(width: StudentsTable.width(column.id))
          }
        }
        .modifier(Stays(fill: fill))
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
        Group {
          HouseMenu {
            Button(Labels.openStudentPage) { model.open(row) }
            Button(Labels.withdraw) { model.askToWithdraw(row) }
          } label: {
            Image(systemName: "ellipsis")
          }
          .menuKind(.more)
          .menuIndicator(.hidden)
          .fixedSize()
          .accessibilityLabel("\(Labels.moreFor) \(row.fullName)")
        }
        .frame(width: StudentsTable.more, alignment: .trailing)
      }
      .frame(height: 43)
      if let words = model.says[row.key], !words.isEmpty {
        Text(words)
          .font(.system(size: Look.textSm)).foregroundStyle(Look.score1Text).spoken(words)
          .padding(.bottom, Look.space2)
      }
    }
    .disabled(!canChange)
    .padding(.horizontal, Look.space3)
    .background(fill)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
    .onHover { isOver = $0 }
  }

  private func box(_ column: Rules.StudentBox) -> some View {
    let (box, saved) = (ClassStudentsModel.Box(row: row.key, detail: column.id), row.saved(column.id))
    let isWrong = !model.boxes.problem(in: box, saved: saved).isEmpty || model.refusedNow == box
    return TextField(column.head, text: model.boxes.binding(to: box, saved: saved), prompt: prompt(column.id))
      .labelsHidden()
      .textFieldStyle(.plain)
      .font(.system(size: Look.textSm, weight: column.isName ? .semibold : .regular))
      .modifier(Suggests(words: column.id == .pronouns ? model.pronouns : nil))
      .modifier(TakesListKeyboard(box: box, focus: focus, keys: keys))
      // Return goes on to the next student, and so do ↓ and ↑, but not in a date.
      .onSubmit {
        model.boxes.leave(box)
        step(from: box, by: 1)
      }
      .onKeyPress(keys: [.upArrow, .downArrow]) { press in
        if keys.holds(press) { return .handled }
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
      .modifier(TableBox(isRowOver: isOver, isTyping: focus.wrappedValue == box, isWrong: isWrong))
  }

  private func step(from box: ClassStudentsModel.Box, by: Int) {
    if let next = model.next(to: box, by: by) { keys.go(from: box, to: next, focus) }
  }

  private func prompt(_ detail: Door.StudentDetail) -> Text? {
    switch detail {
    case .preferred: Text("—").foregroundStyle(Look.link).fontWeight(.semibold)
    case .born: Text("YYYY-MM-DD")
    default: nil
    }
  }

  /// A chip each, which a press takes away, and + for the ones they don't have.
  private var given: some View {
    let cell = model.designations[row.key]
    return HStack(spacing: 6) {
      ForEach(row.designations, id: \.code) { each in
        Button {
          model.give(each.code, false, to: row)
        } label: {
          HStack(spacing: 3) {
            Text(each.code).bold()
            Text(each.name).lineLimit(1)
            Text("×").accessibilityHidden(true)
          }
          .font(.system(size: Look.textXs))
          .padding(.horizontal, 6)
          .padding(.vertical, 2)
          .background(Look.surface2, in: .rect(cornerRadius: Look.radiusXs))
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
      .controlSize(.small)
      .menuIndicator(.hidden)
      .fixedSize()
      .accessibilityLabel("\(Labels.addDesignation), \(row.fullName)")
    }
  }
}

/// What a box suggests as it is typed in. Only where there is something to: macOS makes a window for each box that
/// suggests, and a class has a hundred that don't.
private struct Suggests: ViewModifier {
  let words: [String]?

  func body(content: Content) -> some View {
    if let words {
      content.textInputSuggestions { ForEach(words, id: \.self) { Text($0).textInputCompletion($0) } }
    } else {
      content
    }
  }
}

/// Just added by an import.
private struct New: View {
  var body: some View {
    Text(Rules.ClassSettingsImportLabels.isNew)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(Look.link)
      .padding(.horizontal, 7)
      .padding(.vertical, 1)
      .background(Look.activeLight, in: .rect(cornerRadius: 8))
      .fixedSize()
  }
}

/// A box of the table: only its words until its row is pointed at, then an edge, and a ring while it is typed in
/// (StudentsTable.module.css).
private struct TableBox: ViewModifier {
  let isRowOver: Bool
  let isTyping: Bool
  let isWrong: Bool
  @State private var isOver = false

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: 6)
    content
      .padding(.horizontal, 7)
      .padding(.vertical, 5)
      .background(isOver || isTyping ? Look.surface : .clear, in: shape)
      .overlay { shape.strokeBorder(edge) }
      .background {
        if isTyping || isWrong {
          shape.inset(by: -1.5).stroke(isWrong ? Look.priorityLight : Look.activeLight, lineWidth: 3)
        }
      }
      .padding(.horizontal, -Look.space2)
      .onHover { isOver = $0 }
  }

  private var edge: Color {
    if isWrong { return Look.score1 }
    if isTyping { return Look.active }
    return isOver ? Look.border : isRowOver ? Look.dividerMedium : .clear
  }
}
