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
  /// How much of the page a comment of several lines is over.
  @State private var typing = Typing()
  @State private var covered: CGFloat = 0

  private static let top = "top"

  /// Wide enough for the work beside the grading, once any has shown.
  private var width: CGFloat {
    grader.work.wasBeside ? max(room.width - 24, 704) : min(960, max(room.width - 48, 704))
  }

  var body: some View {
    let shown = grader.shown
    VStack(spacing: 0) {
      GraderTop(grader: grader)
      Divider()
      GraderHalves(grader: grader, total: width, focus: $focus) {
        VStack(spacing: 0) {
          grading.overlayPreferenceValue(KeptClear.self) {
            if !grader.work.isBeside { GraderMessage(grader: grader, clear: $0, covered: covered) }
          }
          Divider()
          GraderFoot(grader: grader, focus: $focus, covers: $covered)
        }
      }
    }
    .focusEffectDisabled(false)
    // As tall as the page for every student, so Return & Next is always in the same place.
    .frame(width: width, height: room.height - 16)
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .background(GraderKeys(grader: grader))
    .focusable()
    .focusEffectDisabled()
    .focused($focus, equals: .page)
    .onChange(of: focus) { grader.went(to: focus) }
    .onChange(of: grader.focus) { focus = grader.focus }
    .background(WindowFound { typing.watch($0) })
    .onCommand(Selector(("undo:")), perform: grader.canUndo || typing.isIn ? { grader.keys?.undo() } : nil)
    .onCommand(Selector(("redo:"))) { grader.keys?.undo(again: true) }
    .task(id: desk.version) { await grader.read() }
    .onChange(of: grader.isDone) { dismiss() }
    .modifier(AsksFirst(asked: asked))
    .sheet(isPresented: isCaughtUp) { if let done = grader.caughtUp { CaughtUpSheet(done: done, grader: grader) } }
    .sheet(item: Bindable(grader).revising) { ReviseSheet(revising: $0, grader: grader) }
    .sheet(item: Bindable(grader).printing) { PrintRubricsBox(work: $0) { grader.printed($0) } }
    .sheet(
      isPresented: Binding {
        grader.editingRubric != nil
      } set: {
        if !$0 { grader.editingRubric = nil }
      }
    ) { if let talking = grader.editingRubric { RubricFromGrader(talking: talking) } }
    .spoken(grader.told?.words)
    .spoken(shown.bar.name)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(shown.bar.title)
  }

  /// All Caught Up asks its own question, over itself.
  private var asked: Binding<MenuQuestion?> {
    Binding {
      grader.caughtUp == nil ? grader.asked : nil
    } set: {
      grader.asked = $0
    }
  }

  private var isCaughtUp: Binding<Bool> {
    Binding {
      grader.caughtUp != nil
    } set: {
      if !$0 { grader.caughtUp = nil }
    }
  }

  private var grading: some View {
    ScrollViewReader { scroll in
      ScrollView {
        GraderBody(grader: grader, focus: $focus)
          .id(Self.top)
      }
      .contentMargins(.bottom, covered, for: .scrollContent)
      .onChange(of: grader.shown.cell) { scroll.scrollTo(Self.top, anchor: .top) }
      .onChange(of: focus) {
        withAnimation(.easeOut(duration: Look.motionFast)) {
          switch focus {
          case .card(let row): scroll.scrollTo(row)
          case .line: scroll.scrollTo(focus)
          default: break
          }
        }
      }
    }
    .background(Look.bg)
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
        // In a run, › on the last student says what comes next, or Finish.
        if bar.next.piece != nil || bar.next.isFinish {
          Button(bar.next.isFinish ? bar.next.label : "\(bar.next.label) →") { grader.step(\.next) }.fixedSize()
        }
        Text(bar.name)
          .font(.system(size: Look.textXl, weight: .semibold))
          .lineLimit(1)
          .layoutPriority(1)
          .help(bar.name)
          .accessibilityAddTraits(.isHeader)
        if let printed = bar.printed { PrintedStamp(printed: printed) }
        if !bar.count.isEmpty {
          Text(bar.count).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).fixedSize()
        }
        if let work = grader.shown.work { WorkChips(says: work, grader: grader) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      VStack(spacing: 0) {
        Text(bar.title).font(.system(size: Look.textMd, weight: .semibold)).help(bar.title)
        if bar.needsCategory {
          // Under the title it is about, where the name at the left leaves it room.
          Chip(words: Labels.needsCategory, ink: Look.demoPillText, fill: Look.demoPillBg).help(Labels.needsCategoryTip)
        } else if !bar.countsAs.isEmpty {
          Text(bar.countsAs).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
      }
      .lineLimit(1)
      HStack(spacing: Look.space2) {
        if let show = grader.shown.show { WhoToGrade(show: show, grader: grader) }
        if hasMore { more }
        Button(Labels.done) { grader.close() }.blue(!bar.isDoneGrey)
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
      .disabled(step.studentId == nil && !step.isFinish)
  }

  private var hasMore: Bool {
    let shown = grader.shown
    return shown.offersLevelWords || shown.print != nil || shown.unsubmit != nil || canFloat
  }

  /// With the work above the rubric there is no edge between them, and nothing to float.
  private var canFloat: Bool { grader.work.isBeside && !grader.work.edge.isStacked }

  private var more: some View {
    Menu {
      if grader.shown.offersLevelWords {
        Toggle(
          Labels.levelWords, systemImage: "text.below.rectangle",
          isOn: Binding {
            grader.hasLevelWords
          } set: {
            grader.showLevelWords($0)
          })
      }
      if canFloat {
        Toggle(
          Labels.rubricOver, systemImage: "rectangle.righthalf.inset.filled",
          isOn: Binding {
            grader.work.edge.isOver
          } set: { _ in
            grader.work.edge.swapPlace()
          })
      }
      if let print = grader.shown.print {
        Button(print.label, systemImage: "printer") { grader.print() }
      }
      if grader.shown.unsubmit != nil {
        Divider()
        Button(Labels.unsubmit, systemImage: "trash", role: .destructive) { [cell = grader.shown.workCell] in
          grader.unsubmit(cell)
        }
      }
    } label: {
      Text(Image(systemName: "ellipsis"))
    }
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
    .accessibilityLabel(Labels.more)
  }
}

/// The Overall Comment, the grade so far and its Return, always in view.
private struct GraderFoot: View {
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding
  @Binding var covers: CGFloat

  private nonisolated static let atRest = "atRest"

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
        if isAtRest {
          Text(" ").frame(maxWidth: .infinity).modifier(InCommentBox())
        } else {
          CommentBox(
            grader: grader, focus: focus, box: .comment, placeholder: comment.placeholder,
            spoken: Labels.overallComment)
          // They show while the keyboard is in it.
          if focus.wrappedValue == .box(.comment) { CommentOffers(grader: grader, box: .comment, rowId: nil) }
        }
      }
      HStack(spacing: Look.space2) {
        if let grade = grader.shown.grade {
          figure(Labels.grade, grade.words, grade.colour)
        }
        ForEach(grader.shown.benchmark?.foot ?? [], id: \.label) { each in
          figure(each.label, each.text, each.level == 0 ? Look.text2 : Look.level(each.level))
            .padding(.trailing, Look.space3)
        }
        if let returning = grader.shown.returning { GraderReturning(returning: returning, grader: grader) }
      }
      .frame(height: 32)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func figure(_ label: String, _ words: String, _ colour: Color) -> some View {
    HStack(spacing: Look.space2) {
      Text(label).foregroundStyle(Look.text2)
      Text(words).fontWeight(.semibold).foregroundStyle(colour)
    }
    .font(.system(size: Look.textMd))
    .accessibilityElement(children: .combine)
  }
}

extension Rules.GraderGrade {
  var colour: Color {
    switch tone {
    case .level: Look.level(level)
    case .ink: Look.text
    case .muted: Look.text2
    }
  }
}

extension Grader {
  /// What a box shows and takes, on the page it is drawn for.
  func binding(to box: Box) -> Binding<String> {
    let (place, was) = (place, text(in: box))
    return Binding {
      was
    } set: {
      self.grey = ""
      let now = place == self.place ? self.text(in: box) : was
      self.type(self.fitted(box.takes($0, over: now), from: $0), was: was, in: box, on: place)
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
