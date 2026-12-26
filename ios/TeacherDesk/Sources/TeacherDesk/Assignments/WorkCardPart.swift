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
  /// What of the page the card shows, so it is drawn again only when that changes.
  let place: CardStand
  @State private var isOver = false
  @State private var height: CGFloat = 0
  @FocusState private var isInActions: Bool
  @Environment(\.isNarrowPage) private var isNarrow

  private var leads: Rules.CardLeads? { place.leads }
  private var landing: Landing.How? { place.landing }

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
        shape.fill(Look.surface).shaded(Look.shadowSm)
      }
    }
    .overlay { if landing == .stack { stack } }
    .modifier(LandingLine(how: landing))
    .opacity(place.isMoved ? 0.35 : 1)
    .onHover { isOver = $0 }
    .task(id: isOver) { if isOver { await model.readEarly(card) } }
    .onGeometryChange(for: CGFloat.self) {
      $0.size.height
    } action: {
      height = $0
    }
    .onDrop(of: [MovedWork.type], delegate: CardDrop(card: card, isLoose: isLoose, height: height, model: model))
  }

  private var stack: some View {
    RoundedRectangle(cornerRadius: Look.radiusLg).strokeBorder(Look.accentPurple, lineWidth: 2)
      .overlay(alignment: .bottom) {
        Text(Labels.createModule)
          .font(.system(size: Look.textXs, weight: .semibold))
          .foregroundStyle(Look.onFill)
          .padding(.horizontal, Look.space3)
          .padding(.vertical, 2)
          .background(Look.accentPurple, in: .rect(cornerRadius: Look.radius))
          .offset(y: Look.space3)
      }
  }

  private var heading: some View {
    HStack(spacing: Look.space3) {
      if place.mayMove { Grip(moved: .work(card.id, isLoose: isLoose), model: model) }
      VStack(alignment: .leading, spacing: Look.space2) {
        Text(card.title)
          .font(.system(size: Look.textLg, weight: .bold))
          .foregroundStyle(card.isDraft ? Look.text2 : Look.text)
          .fixedSize(horizontal: false, vertical: true)
          .frame(minHeight: 21)
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(level)
          .overlay { head.triangle(isOpen: card.isOpen, acts: card.isOpen ? [] : acts) }
        about
        // In a narrow window an open card's buttons have rows of their own.
        if isNarrow, card.isOpen, hasButtons { Wrapping(across: Look.space2, down: Look.space2) { eachButton } }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if card.isOpen {
        HStack(spacing: Look.space2) {
          if !isNarrow { buttons }
          more
        }
        .buttonStyle(.outline).fixedSize()
      }
    }
    .padding(.leading, Look.space4)
    .padding(.trailing, Look.space10)
    .padding(.vertical, Look.space3)
    .overlay(alignment: .trailing) { if !card.isOpen { closedActions } }
    .overlay(alignment: .trailing) {
      TurningChevron(key: card.key, isOpen: card.isOpen, opening: model.opening, ink: Look.text3)
        .padding(.trailing, Look.space4)
    }
    .modifier(head)
    .contextMenu { CardMenu(card: card, groups: leads?.menu ?? [], model: model) }
  }

  /// A closed card has no buttons until the pointer or the keyboard is on it: they come up over its right end, and move
  /// nothing. The rest of a class's cards draw none.
  private var closedActions: some View {
    let isShown = isOver || isInActions || head.hasKeyboard
    let ground = card.isDraft ? Look.bg : Look.surface
    return ZStack {
      if isShown {
        actions
          .padding(.leading, Look.space6)
          .background {
            HStack(spacing: 0) {
              LinearGradient(colors: [ground.opacity(0), ground], startPoint: .leading, endPoint: .trailing)
                .frame(width: Look.space5)
              ground
            }
          }
          .padding(.trailing, Look.space10)
          .transition(.opacity)
      }
    }
    .animation(Look.easeOut(Look.durationMicro), value: isShown)
  }

  /// A closed card's buttons and its ⋯, where they are not drawn.
  private var acts: [FoldButton.Act] {
    var acts: [FoldButton.Act] = []
    func add(_ id: String, _ name: String) {
      acts.append(.init(name: name) { [model, card] in model.choose(id, on: card) })
    }
    if let returns = leads?.returns { add("return", returns.label) }
    if !card.asking.isEmpty, !card.isDraft {
      acts.append(.init(name: card.asking) { [model, card] in model.over = .asking(card.id) })
    }
    for line in leads?.menu.flatMap(\.self) ?? [] where line.off.isEmpty {
      if line.lines.isEmpty { add(line.id, line.name) }
      for each in line.lines.flatMap(\.self) where each.off.isEmpty { add(each.id, "\(line.name) \(each.name)") }
    }
    return acts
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
          .buttonStyle(.bare)
          .accessibilityLabel(chip.spoken)
          .accessibilityAddTraits(place.isCategoryOn ? .isSelected : [])
        } else {
          ChipPart(chip: chip)
        }
      }
      ForEach(card.copies, id: \.classId) { copy in
        Button("⇄ \(Labels.alsoIn) \(copy.shortName)") { model.open(copy) }
          .buttonStyle(.bare)
          .font(.system(size: Look.textXs, weight: .semibold))
          .foregroundStyle(Look.link)
          .padding(.horizontal, Look.space2)
          .frame(minHeight: 20)
          .background(Look.activeLight, in: .rect(cornerRadius: Look.radius))
          .help("Open this assessment in \(copy.name)")
      }
      if !card.dates.isEmpty { Text(card.dates).font(.system(size: Look.textSm)).frame(minHeight: 20) }
      ForEach(card.counts, id: \.self) { ChipPart(chip: $0) }
      if let quiz = place.quiz {
        QuizLine(classId: model.classId, id: card.id, show: place.show, line: quiz).font(.system(size: Look.textSm))
      }
    }
  }

  private var actions: some View {
    HStack(spacing: Look.space2) {
      buttons
      more
    }
    .buttonStyle(.outline)
    .fixedSize()
    .focused($isInActions)
  }

  private var hasButtons: Bool {
    card.isDraft || card.mayGradeWork || leads?.returns != nil || !card.asking.isEmpty
  }

  private var buttons: some View { HStack(spacing: Look.space2) { eachButton }.fixedSize() }

  @ViewBuilder private var eachButton: some View {
    if card.isOpen, !card.listening.isEmpty { ListenToAll(card: card, model: model) }
    Group {
      if card.isOpen, card.mayGradeWork {
        Button(card.listening.isEmpty ? Labels.gradeSubmissions : "\(Labels.gradeSubmissions) · \(card.listening)") {
          model.gradeWaiting(card)
        }
      }
      if let returns = leads?.returns {
        Button(returns.label, systemImage: "paperplane") { model.choose("return", on: card) }
          .help(returns.tip)
          .accessibilityLabel("\(returns.label), \(card.title)")
      }
      if !card.asking.isEmpty, !card.isDraft {
        Button(card.asking, systemImage: "person.2") { model.over = .asking(card.id) }
      }
    }
    .buttonStyle(.tinted)
    if card.isDraft {
      Button(Labels.assign) { model.choose("assign", on: card) }
        .buttonStyle(.main)
        .accessibilityLabel("\(Labels.assign) \(card.title)")
    }
  }

  private var more: some View {
    HouseMenu {
      CardMenu(card: card, groups: leads?.menu ?? [], model: model)
    } label: {
      Image(systemName: "ellipsis")
    }
    .redLines((leads?.menu ?? []).joined().filter(\.isDanger).map(\.name))
    .menuKind(.more)
    .menuIndicator(.hidden)
    .fixedSize()
    .accessibilityLabel("More for \(card.title)")
  }

  /// Class Results ends the line of what the work counts for, where there is room.
  private var hasResultsBeside: Bool { !isNarrow && !card.isDraft && !card.means.isEmpty }

  @ViewBuilder private var inside: some View {
    if !card.body.isEmpty || !card.means.isEmpty || card.isDraft {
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
          HStack(alignment: .firstTextBaseline, spacing: Look.space4) {
            Text(card.means)
              .font(.system(size: Look.textSm))
              .foregroundStyle(Look.text2)
              .lineSpacing(3)
              .fixedSize(horizontal: false, vertical: true)
              .frame(maxWidth: .infinity, minHeight: 20, alignment: .leading)
            if hasResultsBeside { ResultsAtEnd(id: card.id, model: model) }
          }
        }
        if card.isDraft { Button(Labels.editAssessment) { model.choose("edit", on: card) } }
      }
      .padding([.horizontal, .bottom], Look.space4)
    }
    if !card.isDraft { CardGrading(card: card, model: model, hasResults: !hasResultsBeside) }
  }
}

/// What of the page a card shows beyond its own words.
struct CardStand: Equatable {
  let leads: Rules.CardLeads?
  let quiz: Rules.QuizCardLine?
  let landing: Landing.How?
  let isMoved: Bool
  let mayMove: Bool
  let isCategoryOn: Bool
  let show: Rules.WorkShow

  @MainActor init(_ card: Rules.WorkCard, in model: AssignmentsModel) {
    leads = model.page?.cards[card.id]
    quiz = card.isDraft ? nil : model.quizzes[card.id]
    landing = model.landing.flatMap { $0.on == .card(card.id) ? $0.how : nil }
    isMoved = if model.landing != nil, case .work(card.id, _) = model.moved { true } else { false }
    mayMove = model.shown?.isNarrowed == false
    isCategoryOn = card.categoryId.map { model.page?.asked.categories.contains($0) == true } ?? false
    show = model.page?.asked.show ?? .all
  }
}

/// A press on one card draws only it again. What a press does is found by its key, so an older press still finds its card.
/// The comparison is not the card's own: SwiftUI would use that inside the card too, where it leaves out what the card
/// keeps for itself.
struct CardIfChanged: View, @MainActor Equatable {
  let part: WorkCardPart

  var body: some View { part }

  static func == (one: CardIfChanged, other: CardIfChanged) -> Bool {
    let (was, now) = (one.part, other.part)
    return was.card == now.card && was.place == now.place && was.isLoose == now.isLoose && was.level == now.level
      && was.head.hasKeyboard == now.head.hasKeyboard && was.model === now.model
  }
}

/// Everything else there is to do with the work. A line apart, or with a list beside it, as the rules give them.
struct CardMenu: View {
  let card: Rules.WorkCard
  let groups: [[Rules.CardMenuLine]]
  let model: AssignmentsModel

  private static let symbols = [
    "results": "chart.bar", "print": "printer", "viewAs": "eye", "addWork": "plus.rectangle.on.folder",
    "changeGroups": "person.2",
    "workWall": "square.grid.2x2",
    "edit": "pencil",
    "duplicate": "plus.square.on.square", "copy": "doc.on.doc", "takeBack": "arrow.uturn.backward",
    "assign": "paperplane", "unassign": "eye.slash", "delete": "trash",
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
      model.choose(line.id, on: card)
    } label: {
      if let symbol = Self.symbols[line.id] { Label(line.name, systemImage: symbol) } else { Text(line.name) }
    }
    .disabled(!line.off.isEmpty)
    .help(line.off.isEmpty ? line.id == "unassign" ? Labels.unassignTip : "" : line.off)
  }
}
