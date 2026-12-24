import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// One piece of work: what it is, when, and how its marking stands. Its heading opens it, to grade in
/// (web/AssignmentCard.tsx).
struct WorkCardPart: View {
  let card: Rules.WorkCard
  /// Under a folder's heading, or the page's own in a class with none.
  let level: AccessibilityHeadingLevel
  let model: AssignmentsModel
  /// In no module, so another like it can be dropped on it to make one.
  let isLoose: Bool
  let head: FoldHead
  @State private var isOver = false
  @State private var height: CGFloat = 0
  @FocusState private var isInActions: Bool
  @Environment(\.isNarrowPage) private var isNarrow

  private var leads: Rules.CardLeads? { model.page?.cards[card.id] }
  private var landing: Landing.How? { model.landing.flatMap { $0.on == .card(card.id) ? $0.how : nil } }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      heading
      if card.isOpen { inside }
    }
    .background {
      let shape = RoundedRectangle(cornerRadius: Look.radiusLg)
      // Only the teacher sees a Draft.
      if card.isDraft {
        shape.strokeBorder(Look.dividerMedium, style: Look.draftLine)
      } else {
        shape.fill(Look.surface).shadow(color: .black.opacity(0.06), radius: 1, y: 1)
      }
    }
    .overlay { if landing == .stack { stack } }
    .modifier(LandingLine(how: landing))
    .opacity(isMoved ? 0.5 : 1)
    .onHover { isOver = $0 }
    .onGeometryChange(for: CGFloat.self) {
      $0.size.height
    } action: {
      height = $0
    }
    .onDrop(of: [MovedWork.type], delegate: CardDrop(card: card, isLoose: isLoose, height: height, model: model))
  }

  private var isMoved: Bool {
    if model.landing != nil, case .work(card.id, _) = model.moved { true } else { false }
  }

  private var stack: some View {
    ZStack {
      RoundedRectangle(cornerRadius: Look.radiusLg).fill(Look.activeLight).strokeBorder(Look.active, lineWidth: 2)
      Text(Labels.createModule).font(.system(size: Look.textMd, weight: .bold)).foregroundStyle(Look.link)
    }
  }

  private var heading: some View {
    HStack(spacing: Look.space3) {
      if model.shown?.isNarrowed == false { Grip(moved: .work(card.id, isLoose: isLoose), model: model) }
      VStack(alignment: .leading, spacing: Look.space2) {
        Text(card.title)
          .font(.system(size: Look.textLg, weight: .bold))
          .foregroundStyle(card.isDraft ? Look.text2 : Look.text)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(level)
          .overlay { head.triangle(isOpen: card.isOpen) }
        about
        // In a narrow window an open card's buttons have a row of their own.
        if isNarrow, card.isOpen { actions }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if !isNarrow || !card.isOpen { actions }
      Chevron(isOpen: card.isOpen).foregroundStyle(Look.text3)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .modifier(head)
    .contextMenu { CardMenu(card: card, groups: leads?.menu ?? [], model: model) }
  }

  private var about: some View {
    Wrapping(across: Look.space2, down: Look.space2) {
      ForEach(card.chips, id: \.self) { chip in
        if chip.look == .category, let id = card.categoryId {
          Button {
            model.change { try await $0.pressCategory($1, id: id) }
          } label: {
            ChipPart(chip: chip)
          }
          .buttonStyle(.plain)
          .accessibilityLabel(chip.spoken)
          .accessibilityAddTraits(model.page?.asked.categories.contains(id) == true ? .isSelected : [])
        } else {
          ChipPart(chip: chip)
        }
      }
      ForEach(card.copies, id: \.classId) { copy in
        Button("⇄ \(Labels.alsoIn) \(copy.shortName)") { model.open(copy) }
          .buttonStyle(.plain)
          .font(.system(size: Look.textXs, weight: .semibold))
          .foregroundStyle(Look.link)
          .frame(minHeight: 20)
          .help("Open this assessment in \(copy.name)")
      }
      if !card.dates.isEmpty { Text(card.dates).font(.system(size: Look.textSm)).frame(minHeight: 20) }
      ForEach(card.counts, id: \.self) { ChipPart(chip: $0) }
      if !card.isDraft {
        QuizLine(classId: model.classId, id: card.id, show: model.page?.asked.show ?? .all).font(
          .system(size: Look.textSm))
      }
    }
  }

  /// On a closed card they show when the pointer or the keyboard is there. They keep their room, so nothing moves.
  private var actions: some View {
    let isShown = card.isOpen || isOver || isInActions
    return HStack(spacing: Look.space2) {
      if card.isOpen, card.mayGradeWork {
        Button(card.listening.isEmpty ? Labels.gradeSubmissions : "\(Labels.gradeSubmissions) · \(card.listening)") {
          model.grade(card.id, only: card.toGrade)
        }
      }
      if let returns = leads?.returns {
        Button(returns.label, systemImage: "paperplane") { _ = model.choose("return", on: card) }
          .help(returns.tip)
          .accessibilityLabel("\(returns.label), \(card.title)")
      }
      if !card.asking.isEmpty, !card.isDraft { Button(card.asking) { model.over = .asking(card.id) } }
      if card.isDraft {
        Button(Labels.assign) { _ = model.choose("assign", on: card) }
          .buttonStyle(.borderedProminent)
          .accessibilityLabel("\(Labels.assign) \(card.title)")
      }
      Menu {
        CardMenu(card: card, groups: leads?.menu ?? [], model: model)
      } label: {
        Image(systemName: "ellipsis")
      }
      .menuStyle(.button)
      .menuIndicator(.hidden)
      .fixedSize()
      .accessibilityLabel("More for \(card.title)")
    }
    .buttonStyle(.bordered)
    .controlSize(.small)
    .fixedSize()
    .focused($isInActions)
    .opacity(isShown ? 1 : 0)
    .allowsHitTesting(isShown)
  }

  private var inside: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !card.body.isEmpty {
        Text(card.body)
          .font(.system(size: Look.textBase))
          .lineSpacing(4)
          .foregroundStyle(Look.text2)
          .textSelection(.enabled)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: 560, alignment: .leading)
      }
      if !card.means.isEmpty {
        Text(card.means)
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
      }
      if card.isDraft {
        Button(Labels.editAssessment) { _ = model.choose("edit", on: card) }
      } else {
        CardGrading(card: card, model: model)
      }
    }
    .padding([.horizontal, .bottom], Look.space4)
  }
}

/// Everything else there is to do with the work. A line apart, or with a list beside it, as the rules give them.
struct CardMenu: View {
  let card: Rules.WorkCard
  let groups: [[Rules.CardMenuLine]]
  let model: AssignmentsModel
  @Environment(\.openURL) private var openURL

  private static let symbols = [
    "results": "chart.bar", "print": "printer", "viewAs": "eye", "addWork": "plus.rectangle.on.folder",
    "changeGroups": "person.2",
    "workWall": "square.grid.2x2",
    "edit": "pencil",
    "duplicate": "plus.square.on.square", "copy": "doc.on.doc", "takeBack": "arrow.uturn.backward",
    "assign": "paperplane", "unassign": "eye.slash", "today": "arrow.up.forward.app", "delete": "trash",
  ]

  var body: some View {
    ForEach(Array(groups.enumerated()), id: \.offset) { at, group in
      if at > 0 { Divider() }
      ForEach(group) { line in
        if line.lines.isEmpty { button(line) } else { list(line) }
      }
    }
  }

  private func list(_ line: Rules.CardMenuLine) -> some View {
    Menu(line.name) { ForEach(line.lines.flatMap { $0 }) { button($0) } }
  }

  private func button(_ line: Rules.CardMenuLine) -> some View {
    Button(role: line.isDanger ? .destructive : nil) {
      if let page = model.choose(line.id, on: card) { openURL(page) }
    } label: {
      if let symbol = Self.symbols[line.id] { Label(line.name, systemImage: symbol) } else { Text(line.name) }
    }
    .disabled(!line.off.isEmpty)
    .help(line.off.isEmpty ? line.id == "unassign" ? Labels.unassignTip : "" : line.off)
  }
}
