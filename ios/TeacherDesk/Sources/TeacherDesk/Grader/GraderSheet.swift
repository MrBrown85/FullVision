import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// The Grader: one student's grade at a time, in a sheet over the page (features/grader/web). A sheet is Apple's way to
/// do one thing over a window: it dims the page, takes the keyboard, and gives it back. All of it is drawn from one
/// answer of the page rules'.
struct GraderSheet: View {
  let grader: Grader
  /// How big the page under it is.
  let room: CGSize
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @FocusState private var focus: Grader.Focus?
  @State private var height: CGFloat = 0
  /// How much of the page a comment of several lines is over.
  @State private var covered: CGFloat = 0

  /// The bar and the foot, which are always in view.
  private static let around: CGFloat = 196
  private static let top = "top"

  var body: some View {
    let shown = grader.shown
    VStack(spacing: 0) {
      GraderTop(grader: grader)
      Divider()
      grading.overlay(alignment: .bottom) { said.padding(.bottom, covered) }
      Divider()
      GraderFoot(grader: grader, focus: $focus, covers: $covered)
    }
    .focusEffectDisabled(false)
    .frame(width: min(960, max(room.width - 48, 704)))
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .background(GraderKeys(grader: grader))
    .focusable()
    .focusEffectDisabled()
    .focused($focus, equals: .page)
    .onChange(of: focus) { grader.went(to: focus) }
    .onChange(of: grader.focus) { focus = grader.focus }
    .onCommand(Selector(("undo:")), perform: canUndo ? { undo() } : nil)
    .onCommand(Selector(("redo:"))) { undo(again: true) }
    .task(id: desk.version) { await grader.read() }
    .onChange(of: grader.isDone) { dismiss() }
    .spoken(grader.told?.words)
    .spoken(shown.bar.name)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(shown.bar.title)
  }

  /// As tall as what is in it, and no taller than the page: then it scrolls.
  private var grading: some View {
    ScrollViewReader { scroll in
      ScrollView {
        GraderBody(grader: grader, focus: $focus)
          .id(Self.top)
          .onGeometryChange(for: CGFloat.self) {
            $0.size.height
          } action: {
            height = $0
          }
      }
      .contentMargins(.bottom, covered, for: .scrollContent)
      .frame(height: min(height, max(room.height - Self.around, 300)))
      .onChange(of: grader.shown.cell) { scroll.scrollTo(Self.top, anchor: .top) }
      .onChange(of: focus) {
        if case .card(let row) = focus { withAnimation(.easeOut(duration: Look.motionFast)) { scroll.scrollTo(row) } }
      }
    }
    .background(Look.bg)
  }

  @ViewBuilder private var said: some View {
    if let told = grader.told {
      UndoMessage(words: told.words, undo: told.change.map { change in { grader.takeBack(change) } })
    }
  }

  // MARK: Undo, in the Edit menu

  /// A box being typed in has its own, and the comment's always.
  private var boxs: UndoManager? {
    let isTyped = grader.typed.map { $0.text != grader.saved(in: $0.box) } ?? false
    return isTyped || focus == .box(.comment) ? NSApp.fieldEditorsUndo : nil
  }

  private var canUndo: Bool { grader.hasUndo || grader.typed != nil || focus == .box(.comment) }

  private func undo(again isRedo: Bool = false) {
    if let boxs { return isRedo ? boxs.redo() : boxs.undo() }
    if isRedo { grader.redo() } else { grader.undo() }
  }
}

extension NSApplication {
  fileprivate var fieldEditorsUndo: UndoManager? {
    windows.compactMap { $0.attachedSheet?.firstResponder as? NSTextView }.first?.undoManager
  }
}

/// ‹ and ›, whose grade it is, the work, and Done.
private struct GraderTop: View {
  let grader: Grader

  private var bar: Rules.GraderBar { grader.shown.bar }

  var body: some View {
    HStack(spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        // They stay where they are however long the name is, so the pointer can stay on one.
        ControlGroup {
          step(bar.previous, "chevron.left", \.previous)
          step(bar.next, "chevron.right", \.next)
        }
        .fixedSize()
        Text(bar.name)
          .font(.system(size: Look.textXl, weight: .semibold))
          .lineLimit(1)
          .help(bar.name)
          .accessibilityAddTraits(.isHeader)
        if bar.needsCategory {
          Chip(words: Labels.needsCategory, ink: Look.demoPillText, fill: Look.demoPillBg)
            .help(Labels.needsCategoryTip)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      VStack(spacing: 0) {
        Text(bar.title).font(.system(size: Look.textMd, weight: .semibold)).help(bar.title)
        if !bar.countsAs.isEmpty {
          Text(bar.countsAs).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
      }
      .lineLimit(1)
      HStack(spacing: Look.space2) {
        if grader.shown.offersLevelWords { more }
        Button(Labels.done) { grader.close() }.buttonStyle(.borderedProminent)
      }
      .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .controlSize(.large)
    .padding(.horizontal, Look.space4)
    .frame(height: 56)
  }

  private func step(
    _ step: Rules.GraderStep, _ icon: String, _ way: KeyPath<Rules.GraderBar, Rules.GraderStep>
  ) -> some View {
    Button(step.label, systemImage: icon) { grader.step(way) }
      .labelStyle(.iconOnly)
      .help(step.label)
      .disabled(step.studentId == nil)
  }

  private var more: some View {
    Menu(Labels.more, systemImage: "ellipsis") {
      Toggle(
        Labels.levelWords,
        isOn: Binding {
          grader.shown.levelWords != .never
        } set: {
          grader.showLevelWords($0)
        })
    }
    .labelStyle(.iconOnly)
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
  }
}

/// The Overall Comment and the grade so far, always in view.
private struct GraderFoot: View {
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding
  @Binding var covers: CGFloat

  private static let atRest = "atRest"

  /// The comment grows up over the rubric, which doesn't move.
  var body: some View {
    foot(isAtRest: true)
      .hidden()
      .frame(maxWidth: .infinity)
      .overlay(alignment: .bottom) {
        foot(isAtRest: false).background(Look.surface).fixedSize(horizontal: false, vertical: true)
          .overlay(alignment: .top) { Divider().offset(y: -1) }
          .onGeometryChange(for: CGFloat.self) {
            max(0, -$0.frame(in: .named(Self.atRest)).minY)
          } action: {
            covers = $0
          }
      }
      .coordinateSpace(.named(Self.atRest))
  }

  private func foot(isAtRest: Bool) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let comment = grader.shown.comment {
        Text(Labels.overallComment).font(.system(size: Look.textBase, weight: .semibold))
        Group { if isAtRest { Text(" ").frame(maxWidth: .infinity) } else { box(comment) } }
          .font(.system(size: Look.textBase))
          .padding(.horizontal, Look.space3)
          .padding(.vertical, Look.space2)
          .background(Look.controlFill, in: .rect(cornerRadius: Look.radius))
      }
      HStack(spacing: Look.space2) {
        if let grade = grader.shown.grade {
          figure(Labels.grade, grade.words, colour(grade))
        }
        ForEach(grader.shown.benchmark?.foot ?? [], id: \.label) { each in
          figure(each.label, each.text, each.level == 0 ? Look.text2 : Look.level(each.level))
            .padding(.trailing, Look.space3)
        }
      }
      .frame(minHeight: 24)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func box(_ comment: Rules.GraderComment) -> some View {
    TextField(comment.placeholder, text: grader.binding(to: .comment), axis: .vertical)
      .textFieldStyle(.plain)
      .lineLimit(1...3)
      .focused(focus, equals: .box(.comment))
      .accessibilityLabel(Labels.overallComment)
  }

  private func figure(_ label: String, _ words: String, _ colour: Color) -> some View {
    HStack(spacing: Look.space2) {
      Text(label).foregroundStyle(Look.text2)
      Text(words).fontWeight(.semibold).foregroundStyle(colour)
    }
    .font(.system(size: Look.textMd))
    .accessibilityElement(children: .combine)
  }

  private func colour(_ grade: Rules.GraderGrade) -> Color {
    switch grade.tone {
    case .level: Look.level(grade.level)
    case .ink: Look.text
    case .muted: Look.text2
    }
  }
}

extension Grader {
  /// What a box shows and takes, for the student it is drawn for.
  func binding(to box: Box) -> Binding<String> {
    let (cell, was) = (shown.cell, text(in: box))
    return Binding {
      was
    } set: {
      self.type($0, was: was, in: box, for: cell)
    }
  }
}

/// A few words on a fill of their own.
struct Chip: View {
  let words: String
  var ink = Look.text
  var fill = Look.controlFill

  var body: some View {
    Text(words)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(ink)
      .lineLimit(1)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 3)
      .background(fill, in: .rect(cornerRadius: Look.radiusSm))
  }
}
