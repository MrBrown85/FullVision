import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.AssignmentsLabels

/// One assessment, each of its boxes saved as it is changed or left (web/bulk/BulkRowOf.tsx).
struct BulkRow: View {
  let row: Rules.BulkLine
  let table: Rules.BulkTable
  let widths: BulkWidths
  let beside: (above: Door.AssessmentId?, below: Door.AssessmentId?)
  let model: BulkModel
  let turns: BulkTurns
  @State private var height: CGFloat = 0
  @State private var isGiving = false
  /// Its menus and boxes are made. Until then their words show in the same places.
  @State private var hasControls = false
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  private var isWhole: Bool { hasControls || hasVoiceOver }

  /// Every box of a row is this tall, so that they line up.
  private static let line: CGFloat = 32

  private var name: String { row.title.isEmpty ? "Untitled" : row.title }
  private var landing: Landing.How? { model.page.landing.flatMap { $0.on == .card(row.id) ? $0.how : nil } }

  private var isMoved: Bool { if case .work(row.id, _) = model.page.moved { true } else { false } }

  var body: some View {
    HStack(spacing: 0) {
      handle.frame(width: BulkWidths.handle, height: Self.line, alignment: .leading)
      Toggle(
        "Select \(name)",
        isOn: Binding {
          row.isTicked
        } set: {
          model.tick(row.id, $0, isRun: NSEvent.modifierFlags.contains(.shift))
        }
      )
      .toggleStyle(.houseTick).labelsHidden()
      .frame(width: BulkWidths.tick, height: Self.line, alignment: .leading)
      ForEach(table.columns) { column in
        cell(column.id).frame(minHeight: Self.line).padding(.horizontal, Look.space1).frame(
          width: widths.of(column.id), alignment: .leading)
      }
      Button(Labels.open) { model.page.desk.editAssessment(row.id) }
        .buttonStyle(.blueWords).fontWeight(.semibold)
        .padding(.leading, Look.space1)
        .frame(height: Self.line)
        .accessibilityLabel("\(Labels.open) \(name)")
      Spacer(minLength: 0)
    }
    .controlSize(.small)
    .font(.system(size: Look.textSm))
    .padding(.horizontal, Look.space2)
    .padding(.vertical, Look.space1)
    .background(row.isTicked ? Look.focusBannerBg : .clear)
    .opacity(isMoved ? 0.35 : 1)
    .modifier(LandingLine(how: landing))
    .onGeometryChange(for: CGFloat.self) {
      $0.size.height
    } action: {
      height = $0
    }
    .onDrop(of: [MovedWork.type], delegate: BulkDrop(id: row.id, height: height, model: model))
    .task {
      await turns.mine()
      hasControls = true
    }
  }

  /// The row is dragged by this, or moved a place by ↑ and ↓ on it. Not while the list is sorted.
  @ViewBuilder private var handle: some View {
    if table.sorted.isEmpty {
      Grip(moved: .work(row.id, isLoose: false), model: model.page)
        .focusable()
        .onKeyPress(keys: [.upArrow, .downArrow]) { press in
          let isDown = press.key == .downArrow
          guard let to = isDown ? beside.below : beside.above else { return .handled }
          model.move(row.id, beside: to, isAfter: isDown)
          return .handled
        }
        .accessibilityHidden(false)
        .accessibilityLabel("Move \(name) (Up or Down arrow)")
    } else {
      Color.clear  // Its room stays, so the row keeps under its headings.
    }
  }

  @ViewBuilder private func cell(_ column: String) -> some View {
    switch column {
    case "title":
      HStack(spacing: Look.space1) {
        if row.isDraft { Chip(words: Labels.draft) }
        if isWhole { title } else { BoxWords(words: row.title, isTitle: true) }
      }
    case "module": pick(Labels.module, table.rowModules, row.module) { model.change(row.id, .module, to: $0) }
    case "category": category
    case "assigned":
      under(row.seen) {
        if row.assigned.isEmpty {
          noDay(Labels.dateAssigned, .assigned)
        } else {
          day(Labels.dateAssigned, row.assigned) {
            DayBox(name: Labels.dateAssigned, day: row.assigned) { model.change(row.id, .assigned, to: $0) }
          }
        }
      }
    case "due":
      under(row.early, isWarning: true) {
        if row.due.isEmpty {
          noDay(Labels.dueDate, .due)
        } else {
          day(Labels.dueDate, row.due) {
            DayBox(name: Labels.dueDate, day: row.due, canClear: true) { model.change(row.id, .due, to: $0) }
          }
        }
      }
    case "factor": under(row.share) { factor }
    case "scoring": Text(row.scoring).lineLimit(1).help(row.scoring)
    case "sends": pick(Labels.studentsSend, table.sends, row.sends) { model.change(row.id, .sends, to: $0) }
    default: late
    }
  }

  private var title: some View {
    LeftBox(name: Labels.title, saved: row.title, again: model.refused, isTitle: true) {
      let title = String($0.trimmingCharacters(in: .whitespaces).prefix(200))
      if title.isEmpty { return false }
      model.change(row.id, .title, to: title)
      return true
    }
    .help(row.title)
  }

  private func day(_ name: String, _ day: String, @ViewBuilder _ box: () -> some View) -> some View {
    LiveCell(name: name, value: day) {
      box()
    } rest: {
      dayFace(day)
    }
  }

  private func noDay(_ name: String, _ field: Rules.BulkBox) -> some View {
    EmptyDay(name: name) {
      model.change(row.id, field, to: $0)
    } face: {
      dayFace("yyyy-mm-dd")
    }
  }

  private func dayFace(_ words: String) -> some View {
    HStack(spacing: 0) {
      // Never cut: without its last figures a day says nothing.
      Text(words).font(Font(Typeface.figures(Look.textSm))).fixedSize()
      Spacer(minLength: 2)
      Image(systemName: "calendar").foregroundStyle(Look.text2)
    }
    .lineLimit(1)
    .padding(.leading, 11)
    .padding(.trailing, Look.space2)
    .frame(maxWidth: .infinity, minHeight: 28)
    .contentShape(.rect)
  }

  private var category: some View {
    HStack(spacing: 6) {
      Circle().fill(Look.given(row.colour).map { Color(nsColor: $0) } ?? Look.border).frame(width: 8, height: 8)
      let none = Rules.BulkOffer.of(id: "", name: Labels.choose)
      pick(Labels.category, row.category.isEmpty ? [none] + table.rowCategories : table.rowCategories, row.category) {
        if !$0.isEmpty { model.change(row.id, .category, to: $0) }
      }
    }
  }

  private func pick(
    _ name: String, _ offers: [Rules.BulkOffer], _ chosen: String, _ choose: @escaping (String) -> Void
  ) -> some View {
    RowPick(name: name, offers: offers, chosen: chosen, isTicked: row.isTicked, isWhole: isWhole, choose: choose)
  }

  private func under(_ words: String, isWarning: Bool = false, @ViewBuilder _ box: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      box().frame(minHeight: Self.line)
      if !words.isEmpty {
        Text(words).font(.system(size: Look.textXs)).foregroundStyle(isWarning ? Look.score1Text : Look.text2)
          .lineLimit(1).padding(.horizontal, 6).help(words)
      }
    }
  }

  @ViewBuilder private var factor: some View {
    if !row.factor.isEmpty {
      HStack(spacing: 0) {
        step("−", Labels.lowerFactor, by: -1)
        Group {
          if isWhole {
            LeftBox(name: Labels.factor, saved: row.factor, again: model.refused, isBare: true) {
              model.typed($0, factorOf: row)
              return true
            }
          } else {
            BoxWords(words: row.factor, isBare: true)
          }
        }
        .multilineTextAlignment(.center)
        .frame(minWidth: 18, maxWidth: 34)
        step("+", Labels.raiseFactor, by: 1)
      }
      .modifier(QuietEdge(isIn: false))
    }
  }

  private func step(_ mark: String, _ name: String, by steps: Int) -> some View {
    Button {
      model.step(row, by: steps)
    } label: {
      Text(verbatim: mark).foregroundStyle(Look.text2).frame(width: 22, height: 28)
    }
    .buttonStyle(.bare)
    .accessibilityLabel(name)
  }

  /// Until a Day… saves nothing until a day is given.
  private var late: some View {
    under(row.isClosed ? Labels.closed : "", isWarning: true) {
      if isGiving {
        GiveDay(name: Labels.lastDay, first: row.due) {
          isGiving = false
          if let day = $0 { model.change(row.id, .until, to: day) }
        }
      } else if !row.late.isEmpty {
        if isWhole { lateMenu } else { shutLate }
      }
    }
  }

  private var lateMenu: some View {
    HouseMenu(row.late) {
      ForEach(row.lateChoices) { choice in
        Button(choice.name) {
          if choice.id == "until" { isGiving = true } else { model.change(row.id, .late, to: choice.id) }
        }
      }
    }
    .accessibilityLabel(row.lateSpoken)
  }

  private var shutLate: some View {
    DeskButtonFace(kind: .outline, isPressed: false) {
      HStack(spacing: 5) {
        Text(row.late)
        MenuArrow()
      }
    }
  }
}

/// A box that saves as it is left, by Return, Tab or a press elsewhere. Escape puts back what was there.
struct LeftBox: View {
  let name: String
  let saved: String
  /// Shows what is saved again when this goes up.
  let again: Int
  var isTitle = false
  /// What is round it has the edge.
  var isBare = false
  /// Answers whether it took it.
  let leave: (String) -> Bool
  @State private var typed = ""
  @FocusState private var isIn: Bool

  var body: some View {
    TextField(name, text: $typed)
      .labelsHidden()
      .textFieldStyle(.plain)
      .font(.system(size: isTitle ? Look.textBase : Look.textSm, weight: isTitle ? .semibold : .regular))
      .focused($isIn)
      .padding(.horizontal, isBare ? 0 : 6)
      .frame(height: isBare ? 28 : 30)
      .modifier(QuietEdge(isIn: isIn, isOff: isBare))
      .onSubmit(end)
      .onExitCommand { typed = saved }
      .onChange(of: isIn) { _, now in if !now { end() } }
      .onChange(of: saved, initial: true) { typed = saved }
      .onChange(of: again) { if !isIn { typed = saved } }
  }

  private func end() { if typed != saved, !leave(typed) { typed = saved } }
}

/// What such a box shows, before it is made.
private struct BoxWords: View {
  let words: String
  var isTitle = false
  var isBare = false

  var body: some View {
    Text(words)
      .font(.system(size: isTitle ? Look.textBase : Look.textSm, weight: isTitle ? .semibold : .regular))
      .lineLimit(1)
      .frame(maxWidth: .infinity, alignment: isBare ? .center : .leading)
      .padding(.horizontal, isBare ? 0 : 6)
      .frame(height: isBare ? 28 : 30)
  }
}

/// A box among many has an edge only under the pointer, and a blue one while it is typed in
/// (web/bulk/BulkEdit.module.css, `.title` and `.factor`).
struct QuietEdge: ViewModifier {
  let isIn: Bool
  var isOff = false
  @State private var isOver = false

  func body(content: Content) -> some View {
    let edge = RoundedRectangle(cornerRadius: 6)
    content
      .background { if isIn { edge.fill(Look.surface) } }
      .overlay { if !isOff { edge.strokeBorder(isIn ? Look.active : isOver ? Look.border : .clear) } }
      .contentShape(.rect)
      .onHover { isOver = $0 }
  }
}

/// Over a row: its top half is before it, and its bottom half after.
private struct BulkDrop: DropDelegate {
  let id: Door.AssessmentId
  let height: CGFloat
  let model: BulkModel

  func validateDrop(info: DropInfo) -> Bool { if case .work = model.page.moved { true } else { false } }

  func dropUpdated(info: DropInfo) -> DropProposal? {
    guard case .work(let own, _) = model.page.moved, own != id else {
      model.page.land(on: nil)
      return DropProposal(operation: .cancel)
    }
    model.page.land(on: Landing(on: .card(id), how: info.location.y < height / 2 ? .before : .after))
    return DropProposal(operation: .move)
  }

  func dropExited(info: DropInfo) { model.page.land(on: nil) }

  func performDrop(info: DropInfo) -> Bool {
    guard case .work(let own, _) = model.page.moved, let landing = model.page.landing else { return false }
    model.page.land(on: nil)
    model.page.moved = nil
    model.move(own, beside: id, isAfter: landing.how == .after)
    return true
  }
}
