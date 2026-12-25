import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// The Grader: one student's grade at a time, on a card over the page (features/grader/web/Grader.tsx), in a window of its
/// own (GraderWindow.swift). All of it is drawn from one answer of the page rules'.
struct GraderSheet: View {
  let grader: Grader
  let close: () -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.graderLanded) private var landed
  @Environment(\.graderPart) private var part
  @FocusState private var focus: Grader.Focus?
  /// How much of the page a comment of several lines is over.
  @State private var typing = Typing()
  @State private var covered: CGFloat = 0

  private static let top = "top"

  var body: some View {
    GeometryReader { room in
      // It fills the window with the work beside the grading, once any has shown.
      let width = grader.width(in: room.size.width)
      page(width)
        // Otherwise one height for every student, so Return stays where it was pressed.
        .frame(width: width, height: grader.isShort ? nil : room.size.height)
        .clipShape(.rect(cornerRadius: Look.radiusXl))
        .onSurface(Look.radiusXl, Look.shadowLg, fill: Look.bg)
        .onGeometryChange(for: CGRect.self) {
          $0.frame(in: .global)
        } action: {
          landed($0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
    .padding(Look.space3)
  }

  private func page(_ width: CGFloat) -> some View {
    let shown = grader.shown
    return VStack(spacing: 0) {
      GraderTop(grader: grader, isNarrow: width + Look.space3 * 2 <= 900)
      Look.dividerStrong.frame(height: 1)
      if part == .bar {
        Color.clear
      } else {
        GraderHalves(grader: grader, total: width, focus: $focus) {
          VStack(spacing: 0) {
            grading.overlayPreferenceValue(KeptClear.self) {
              if !grader.work.isBeside { GraderMessage(grader: grader, clear: $0, covered: covered) }
            }
            if part == .whole {
              Look.dividerStrong.frame(height: 1)
              GraderFoot(grader: grader, isShort: grader.isShort, focus: $focus, covers: $covered)
            }
          }
        }
      }
    }
    .focusEffectDisabled(false)
    .foregroundStyle(Look.text)
    .background(GraderKeys(grader: grader, isThere: part == .whole))
    .focusable()
    .focusEffectDisabled()
    .focused($focus, equals: .page)
    .onChange(of: focus) { grader.went(to: focus) }
    .onChange(of: grader.focus) { focus = grader.focus }
    .background(WindowFound { typing.watch($0) })
    .onCommand(Selector(("undo:")), perform: grader.canUndo || typing.isIn ? { grader.keys?.undo() } : nil)
    .onCommand(Selector(("redo:"))) { grader.keys?.undo(again: true) }
    .task(id: desk.version) { await grader.read() }
    .onChange(of: grader.isDone) { close() }
    .modifier(AsksFirst(asked: asked))
    .box(isPresented: isCaughtUp) { if let done = grader.caughtUp { CaughtUpSheet(done: done, grader: grader) } }
    .box(item: Bindable(grader).revising) { ReviseSheet(revising: $0, grader: grader) }
    .box(item: Bindable(grader).printing) { PrintRubricsBox(work: $0) { grader.printed($0) } }
    .box(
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

  @ViewBuilder private var grading: some View {
    if grader.isShort {
      ViewThatFits(in: .vertical) {
        GraderBody(grader: grader, focus: $focus)
        scrolled
      }
    } else {
      scrolled
    }
  }

  private var scrolled: some View {
    ScrollViewReader { scroll in
      ScrollView {
        GraderBody(grader: grader, focus: $focus)
          .id(Self.top)
      }
      .contentMargins(.bottom, covered, for: .scrollContent)
      .onChange(of: grader.shown.cell) { scroll.scrollTo(Self.top, anchor: .top) }
      .onChange(of: focus) {
        switch focus {
        case .card(let row): scroll.scrollTo(row)
        case .line: scroll.scrollTo(focus)
        default: break
        }
      }
    }
  }
}

/// ‹ and ›, whose grade it is, the work, and Done.
private struct GraderTop: View {
  let grader: Grader
  /// The name needs the title's room (features/grader/web/Bar.module.css). The window is still called by the title.
  let isNarrow: Bool

  private var bar: Rules.GraderBar { grader.shown.bar }

  var body: some View {
    HStack(spacing: Look.space3) {
      HStack(spacing: Look.space2) {
        step(bar.previous, "chevron.left", \.previous)
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(bar.name)
            .font(.system(size: Look.textXl, weight: .semibold))
            .lineLimit(1)
            .help(bar.name)
            .accessibilityAddTraits(.isHeader)
          if !bar.count.isEmpty {
            Text(bar.count).font(.system(size: Look.textSm)).monospacedDigit().foregroundStyle(Look.text2).fixedSize()
          }
        }
        .layoutPriority(1)
        step(bar.next, "chevron.right", \.next)
        if let printed = bar.printed { PrintedStamp(printed: printed) }
        if bar.needsCategory {
          BarChip(words: Labels.needsCategory, ink: Look.demoPillText, fill: Look.demoPillBg)
            .help(Labels.needsCategoryTip)
        }
        if let work = grader.shown.work { WorkChips(says: work, grader: grader) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if !isNarrow { title }
      HStack(spacing: Look.space2) {
        if let show = grader.shown.show { WhoToGrade(show: show, grader: grader) }
        if hasMore { more }
        Button(Labels.done) { grader.close() }.blue(!bar.isDoneGrey, else: .grey)
      }
      .frame(maxWidth: isNarrow ? nil : .infinity, alignment: .trailing)
    }
    .controlSize(.large)
    .padding(.horizontal, Look.space4)
    .frame(minHeight: 48)
    .background(Look.surface)
  }

  private var title: some View {
    VStack(spacing: 0) {
      Text(bar.title).font(.system(size: Look.textMd, weight: .semibold)).help(bar.title)
      if !bar.countsAs.isEmpty {
        Text(bar.countsAs).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      }
    }
    .lineLimit(1)
  }

  private func step(
    _ step: Rules.GraderStep, _ icon: String, _ way: KeyPath<Rules.GraderBar, Rules.GraderStep>
  ) -> some View {
    // In a run, › on the last student says what comes next, or Finish.
    let hasWords = way == \.next && (step.piece != nil || step.isFinish)
    return Button {
      if let keys = grader.keys { keys.click { grader.step(way) } } else { grader.step(way) }
    } label: {
      HStack(spacing: Look.space2) {
        if hasWords { Text(step.label).lineLimit(1).truncationMode(.tail) }
        if !step.isFinish { Image(systemName: icon) }
      }
    }
    .buttonStyle(StepLook(hasWords: hasWords))
    .help(step.label)
    .accessibilityLabel(step.label)
    .disabled(step.studentId == nil && !step.isFinish)
  }

  private var hasMore: Bool {
    let shown = grader.shown
    return shown.offersLevelWords || shown.print != nil || shown.unsubmit != nil || canFloat
  }

  /// With the work above the rubric there is no edge between them, and nothing to float.
  private var canFloat: Bool { grader.work.isBeside && !grader.work.edge.isStacked }

  private var more: some View {
    HouseMenu {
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
    .redLines(Labels.unsubmit)
    .menuKind(.outline)
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
    .accessibilityLabel(Labels.more)
  }
}

/// The Overall Comment, the grade so far and its Return, always in view.
private struct GraderFoot: View {
  let grader: Grader
  /// The page is as tall as what is in it.
  let isShort: Bool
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
        Text(Labels.overallComment).font(.system(size: Look.textSm, weight: .semibold)).padding(.bottom, -Look.space1)
        if isAtRest {
          Text(" ").frame(maxWidth: .infinity).modifier(InCommentBox(least: least))
        } else {
          CommentBox(
            grader: grader, focus: focus, box: .comment, placeholder: comment.placeholder,
            spoken: Labels.overallComment, least: least)
          // They show while the keyboard is in it.
          if focus.wrappedValue == .box(.comment) { CommentOffers(box: OfferedBox(grader, .comment, nil)) }
        }
      }
      HStack(spacing: Look.space2) {
        if let grade = grader.shown.grade {
          figure(Labels.grade, grade.words, grade.colour)
        }
        ForEach(grader.shown.benchmark?.foot ?? [], id: \.label) { each in
          figure(each.label, each.text, each.level == 0 ? Look.text2 : Look.markWords(each.level))
            .padding(.trailing, Look.space3)
        }
        if let returning = grader.shown.returning { GraderReturning(returning: returning, grader: grader) }
      }
      // Room for two lines beside the button, whoever has them.
      .frame(minHeight: grader.shown.returning == nil ? Look.controlH : 42, alignment: .bottom)
    }
    .padding(.horizontal, grader.side)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.surface)
  }

  /// All of a comment on a page as tall as what is in it.
  private var least: CGFloat { isShort ? 72 : 0 }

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
    case .level: Look.markWords(level)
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

/// ‹ and ›, grey at the ends.
private struct StepLook: ButtonStyle {
  let hasWords: Bool
  @Environment(\.isEnabled) private var isOn
  @State private var isUnder = false

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(isOn ? Look.text : Look.text3)
      .padding(.horizontal, hasWords ? Look.space3 : 0)
      .frame(minWidth: Look.controlH, maxWidth: hasWords ? 220 : Look.controlH, minHeight: Look.controlH)
      .fixedSize()
      .background(isUnder && isOn ? Look.overlayPressed : Look.dividerSubtle, in: .rect(cornerRadius: 10))
      .contentShape(.rect)
      .opacity(isOn ? configuration.isPressed ? 0.7 : 1 : 0.45)
      .animation(Look.easeOut(Look.durationMicro), value: configuration.isPressed)
      .onHover { isUnder = $0 }
  }
}

extension Grader {
  /// From the page's edge to what is on it, and in a card. The work gives its edges to the level names.
  var side: CGFloat { work.isBeside && !work.edge.isStacked ? Look.space3 : Look.space4 }

  /// Graded in a box or two. With no work beside them the page is only as tall as they are, which is the same for everyone
  /// until some are in groups. Whoever is open: a piece shows work for all of the class or for nobody.
  fileprivate var isShort: Bool {
    !work.wasBeside && !shown.hasGroups && [.points, .complete, .dibels].contains(shown.kind)
  }

  /// It fills the window with the work beside the grading, once any has shown.
  fileprivate func width(in room: CGFloat) -> CGFloat { work.wasBeside ? room : min(960, room) }

  /// Where the card will be on a page of this size. Nil when only what is in it can say.
  func card(in page: CGRect) -> CGRect? {
    guard !isShort else { return nil }
    let room = page.insetBy(dx: Look.space3, dy: Look.space3)
    let width = width(in: room.width)
    return CGRect(x: room.midX - width / 2, y: room.minY, width: width, height: room.height)
  }
}
