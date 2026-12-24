import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// The class's assessments in the teacher's order, in their module folders (web/Assignments.tsx). To look at: today's
/// FullVision changes them.
struct AssignmentsPage: View {
  @State private var model: AssignmentsModel
  /// The folder or card whose heading has the keyboard.
  @FocusState private var at: String?

  private static let width: CGFloat = 860

  init(desk: Desk, classId: Door.ClassId) { _model = State(initialValue: AssignmentsModel(desk, classId)) }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      ScrollViewReader { scroll in
        ScrollView {
          // Not lazy: VoiceOver's list of headings has only the ones that are made.
          VStack(spacing: Look.space3) {
            if let list = model.shown { work(list) }
            if model.isComing { ProgressView() }
          }
          .frame(maxWidth: Self.width)
          .padding([.horizontal, .top], Look.space3)
          .padding(.bottom, Look.space8)
          .frame(maxWidth: .infinity)
        }
        .onChange(of: at) { if let at { scroll.scrollTo(at) } }
      }
    }
    .foregroundStyle(Look.text)
    .background(Look.bg)
    .focusedSceneValue(\.newAssessment, model.shown?.mayMake == true ? model.newAssessment : nil)
    .task(id: model.desk.version) { await model.read() }
  }

  /// Every heading in the order they are down the page.
  private var heads: [String] {
    guard let list = model.shown else { return [] }
    return list.folders.flatMap { [$0.key] + ($0.isOpen ? $0.cards.map(\.key) : []) }
      + list.loose.map(\.key)
  }

  private func head(_ key: String, _ name: String, _ press: @escaping () -> Void) -> FoldHead {
    FoldHead(key: key, name: name, heads: heads, at: $at) {
      at = key
      press()
    }
  }

  @ViewBuilder private func work(_ list: Rules.WorkList) -> some View {
    if !list.hasNone, list.mayMake { newAssessment.frame(maxWidth: .infinity, alignment: .trailing) }
    if let empty = list.empty {
      NothingToShow(title: empty.title, hint: empty.hint, tryAgain: empty.canTryAgain ? { model.tryAgain() } : nil)
    }
    if list.hasNone {
      HStack(spacing: Look.space2) {
        if list.mayMakeQuiz { Link("+ \(Labels.newQuiz)", destination: model.newQuiz).buttonStyle(.bordered) }
        if list.mayMake { newAssessment }
      }
      .padding(.bottom, Look.space8)
    }
    ForEach(list.folders, id: \.key) { folder in
      FolderPart(folder: folder, head: head(folder.key, folder.name) { model.press(folder) }) { card($0, .h3) }
    }
    ForEach(list.loose, id: \.key) { card($0, .h2) }
  }

  private func card(_ card: Rules.WorkCard, _ level: AccessibilityHeadingLevel) -> WorkCardPart {
    WorkCardPart(
      card: card, level: level, today: model.today(open: card),
      head: head(card.key, card.title) { model.press(card) })
  }

  private var newAssessment: some View {
    Link("+ \(Labels.newAssessment)", destination: model.newAssessment).buttonStyle(.borderedProminent)
  }
}

/// The heading of a folder or a card. A press anywhere on it folds what is under it, as Return and Space do, and ↑ and ↓
/// go to the headings before and after.
struct FoldHead: ViewModifier {
  let key: String
  let name: String
  let heads: [String]
  let at: FocusState<String?>.Binding
  let press: () -> Void

  func body(content: Content) -> some View {
    content
      .contentShape(.rect)
      .onTapGesture(perform: press)
      .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusSm))
      .focusable()
      .focused(at, equals: key)
      .onKeyPress(keys: [.return, .space], phases: .down) { _ in
        press()
        return .handled
      }
      .onKeyPress(keys: [.upArrow, .downArrow]) { key in go(key.key == .upArrow ? -1 : 1) }
      .id(key)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(name)
  }

  /// The heading for VoiceOver. The pointer goes through it to the heading, or one click would fold and open again.
  func triangle(isOpen: Bool) -> some View {
    FoldButton(name: name, isOpen: isOpen, press: press).allowsHitTesting(false)
  }

  private func go(_ way: Int) -> KeyPress.Result {
    guard let now = heads.firstIndex(of: key), heads.indices.contains(now + way) else { return .ignored }
    at.wrappedValue = heads[now + way]
    return .handled
  }
}
