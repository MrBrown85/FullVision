import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Where the keyboard is in an open card.
enum CardFocus: Hashable {
  /// A row that takes 1 to 4, or C and I: a criterion's line, or a student's on Complete/Incomplete work.
  case row(Door.StudentId, Door.RowId?)
  case box(CardBox)
}

/// The grading in an open card: everyone the work was given to, those Show leaves, or the one student picked
/// (web/grading/CardGrading.tsx). What a level, a comment or a status does is what it does in the Grader.
struct CardGrading: View {
  let card: Rules.WorkCard
  let model: AssignmentsModel
  /// Class Results has a line of its own here. It is over this otherwise.
  let hasResults: Bool
  @FocusState private var at: CardFocus?
  @State private var keys: CardKeyboard
  @State private var width: CGFloat = 0

  init(card: Rules.WorkCard, model: AssignmentsModel, hasResults: Bool) {
    (self.card, self.model, self.hasResults) = (card, model, hasResults)
    _keys = State(initialValue: CardKeyboard(card: card.key))
  }

  private struct Asked: Equatable {
    let read: AssignmentsModel.Asked
    let ask: Rules.WorkAsked?
    let students: [Door.StudentId]?
  }

  var body: some View {
    let asked = Asked(read: model.readFor, ask: model.page?.asked, students: card.students)
    let open = model.grading[card.id]
    let room = width > 0 ? width : model.opening.width
    VStack(alignment: .leading, spacing: 0) {
      Look.dividerSubtle.frame(height: 1)
      if let open {
        content(open)
      } else {
        ProgressView().controlSize(.small).frame(maxWidth: .infinity).padding(Look.space5)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .environment(\.cardRoom, CardRoom(width: room, in: open))
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      (width, model.opening.width) = ($0, $0)
    }
    .task(id: asked) { await model.readGrading(card) }
    .onChange(of: at) { was, now in
      if case .box(let left) = was { model.boxes.leave(left) }
      model.keyboard = now.map { CardPlace(id: card.id, at: $0) }
      if let now { keys.came(to: now, model) }
    }
    .onChange(of: model.grading[card.id]?.blocks.first?.studentId) { carry() }
    .background(WindowFound { keys.window = $0 })
    .onDisappear {
      keys.stay()
      if case .box(let left) = at { model.boxes.leave(left) }
    }
  }

  /// Another student by ← or →: the keyboard goes to the same row of theirs.
  private func carry() {
    guard let was = model.carried, was.id == card.id, let block = model.grading[card.id]?.blocks.first else { return }
    model.carried = nil
    switch was.at {
    case .row(_, let row?):
      let line = block.rows.first { $0.rowId == row }.flatMap { $0.line ?? $0.own.first }
      at = line.map { .row($0.studentId, row) }
    case .row(_, nil): at = .row(block.studentId, nil)
    case .box(let box):
      guard case .score = box.what else { return }
      at = .box(CardBox(cell: model.cell(card.id, block.studentId), what: .score(called: block.called)))
    }
  }

  @ViewBuilder private func content(_ open: Rules.OpenCard) -> some View {
    // A card of marks has it beside its figures.
    if hasResults, open.benchmark != nil || open.kind == .levels {
      ResultsLink(id: card.id, model: model)
        .padding(.horizontal, Look.space4)
        .padding(.vertical, Look.space3)
      Look.dividerSubtle.frame(height: 1)
    }
    if let table = open.benchmark {
      BenchmarkPart(table: table, id: card.id, model: model, at: $at, keys: keys)
    } else if open.kind == .levels {
      // Lazy: a class of thirty has hundreds of levels to press.
      LazyVStack(alignment: .leading, spacing: 0) {
        ForEach(open.blocks, id: \.[in: keys.card]) { block in
          VStack(spacing: 0) {
            // A wide grey band says plainly where one student ends and the next begins.
            if block.studentId != open.blocks.first?.studentId { Look.surface2.frame(height: Look.space2) }
            BlockPart(
              block: block, fills: open.fills, checklistsOpen: open.checklistsOpen, id: card.id, model: model, at: $at,
              keys: keys)
          }
        }
      }
    } else {
      LedgerPart(open: open, id: card.id, isPoints: open.kind == .points, model: model, at: $at, keys: keys)
    }
    if let one = open.one { OneReturnPart(one: one, id: card.id, model: model) }
  }
}

/// "Saved. Not returned yet." with Return, under each card while one student is picked.
private struct OneReturnPart: View {
  let one: Rules.OneReturn
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    HStack(spacing: Look.space3) {
      if !one.mark.isEmpty { Chip(words: one.mark, ink: Look.demoPillText, fill: Look.demoPillBg) }
      Text(one.words)
      if !one.stillSees.isEmpty { Text(one.stillSees).foregroundStyle(Look.text2) }
      Spacer(minLength: 0)
      if one.canReturn { Button(Labels.returnOne) { model.returnOne(id) }.buttonStyle(.main) }
    }
    .font(.system(size: Look.textSm))
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
  }
}

/// Missing, Excused and Late, one at a time. The same one again takes it off.
struct StatusSwitch: View {
  let cell: Door.Cell
  let status: Door.Status?
  let label: String
  let model: AssignmentsModel
  var statuses: [Door.Status] = [.missing, .excused, .late]

  var body: some View {
    HStack(spacing: 0) {
      ForEach(statuses, id: \.self) { each in
        let isOn = status == each
        Button(Self.name(each)) { model.setStatus(each, on: cell) }
          .buttonStyle(StatusPress(isOn: isOn, ink: isOn ? Self.ink(each) : Look.text))
          .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: 9))
    .fixedSize()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }

  private static func name(_ status: Door.Status) -> String {
    switch status {
    case .missing: Shared.missing
    case .excused: Shared.excused
    case .late: Shared.late
    }
  }

  private static func ink(_ status: Door.Status) -> Color {
    switch status {
    case .missing: Look.score1Text
    case .excused: Look.text
    case .late: Look.markLate
    }
  }
}

private struct StatusPress: ButtonStyle {
  let isOn: Bool
  let ink: Color
  @State private var isOver = false

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textXs, weight: isOn ? .bold : .medium))
      .foregroundStyle(ink)
      .padding(.horizontal, Look.space2)
      .frame(height: 24)
      .background {
        if isOn {
          RoundedRectangle(cornerRadius: 7).fill(Look.segThumb).shaded(Look.shadowSm)
        } else if isOver {
          RoundedRectangle(cornerRadius: 7).fill(Look.overlayHover)
        }
      }
      .opacity(configuration.isPressed ? 0.7 : 1)
      .contentShape(.rect)
      .onHover { isOver = $0 }
  }
}

extension Rules.OpenCard {
  /// From a block's Overall Comment to the next student's first row or score: down the card, or with one student picked
  /// to the next in the class list.
  @MainActor func goOn(
    from block: Rules.WorkBlock, in id: Door.AssessmentId, _ model: AssignmentsModel,
    _ at: FocusState<CardFocus?>.Binding, _ keys: CardKeyboard
  ) {
    func first(_ block: Rules.WorkBlock) -> CardFocus {
      if kind == .points {
        return .box(CardBox(cell: model.cell(id, block.studentId), what: .score(called: block.called)))
      }
      let line = block.rows.first.flatMap { $0.line ?? $0.own.first }
      return .row(line?.studentId ?? block.studentId, block.rows.first?.rowId)
    }
    let place = blocks.firstIndex { $0.studentId == block.studentId } ?? 0
    if blocks.indices.contains(place + 1) {
      let next = blocks[place + 1]
      return keys.go(to: first(next), of: next.studentId, at, model)
    }
    guard model.student != nil, model.step(1) else { return at.wrappedValue = nil }
    model.carried = CardPlace(id: id, at: first(block))
  }
}

/// The comment on the whole piece. It saves 0.8 seconds after typing stops, or when it is left.
struct OverallComment: View {
  let block: Rules.WorkBlock
  let cell: Door.Cell
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard
  /// Where Return goes: the next student's first row, or score.
  let next: () -> Void

  var body: some View {
    let box = CardBox(cell: cell, what: .comment)
    let offered = model.offered(for: box, on: nil, saved: block.comment, at)
    VStack(alignment: .leading, spacing: Look.space1) {
      field(box, offered)
      // They show while the keyboard is in it.
      if at.wrappedValue == .box(box) { CommentOffers(box: offered) }
    }
  }

  private func field(_ box: CardBox, _ offered: OfferedBox) -> some View {
    TextField(
      "Overall comment, \(block.name)",
      text: Binding {
        model.boxes.text(in: box, saved: block.comment)
      } set: {
        model.boxes.type($0, in: box, saved: block.comment, rests: .milliseconds(800))
      }, prompt: Text(model.offers.grey(in: box) ?? "Add an overall comment for \(block.called)"), axis: .vertical
    )
    .lineLimit(1...6)
    .textFieldStyle(.house(size: .comment))
    .modifier(TakesKeyboard(place: .box(box), at: at, keys: keys))
    .modifier(TakesOffers(box: box, offered: offered, model: model))
    .onSubmit { if !model.takeGrey(offered) { next() } }
    .onExitCommand { at.wrappedValue = nil }
    .accessibilityLabel("Overall comment, \(block.name)")
  }
}

/// The mark that a grade waits or is returned, and whether its rubric was printed.
struct BlockMarks: View {
  let block: Rules.WorkBlock

  var body: some View {
    if !block.mark.isEmpty { mark(block.mark, isDraft: block.isDraft) }
    if !block.printed.isEmpty { mark(block.printed, isDraft: block.isChanged) }
  }

  private func mark(_ words: String, isDraft: Bool) -> some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(isDraft ? Look.demoPillText : Look.text2)
      .padding(.horizontal, isDraft ? Look.space2 : 0)
      .padding(.vertical, 2)
      .background(isDraft ? Look.demoPillBg : .clear, in: .rect(cornerRadius: Look.radius))
      .fixedSize()
      .frame(minHeight: 28)
  }
}

/// See the Work, which opens the Grader on it, or where nothing is in a + to attach some.
struct BlockWork: View {
  let block: Rules.WorkBlock
  let id: Door.AssessmentId
  let model: AssignmentsModel
  @State private var isOver = false

  var body: some View {
    switch block.work {
    case .none: EmptyView()
    case .attach: AttachWork(block: block, id: id, model: model)
    case .see:
      Button {
        model.grade(id, from: block.studentId)
      } label: {
        Image(systemName: "tray")
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(Look.link)
          .frame(width: 28, height: 28)
          .background { if isOver { RoundedRectangle(cornerRadius: 7).fill(Look.overlayHover) } }
          .contentShape(.rect)
      }
      .buttonStyle(.bare)
      .onHover { isOver = $0 }
      .help(Labels.seeWork)
      .accessibilityLabel("\(Labels.seeWork), \(block.called)")
    }
  }
}

/// Who is in a group, each with their own status and Grade Separately.
struct BlockMembers: View {
  let block: Rules.WorkBlock
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    if !block.members.isEmpty {
      Wrapping(across: Look.space2, down: Look.space2) {
        ForEach(block.members, id: \.studentId) { member in
          let cell = model.cell(id, member.studentId)
          HStack(spacing: Look.space2) {
            Text(member.name).font(.system(size: Look.textBase, weight: .semibold))
            if member.isSeparate {
              Text(Labels.gradedSeparately).font(.system(size: Look.textSm, weight: .medium))
                .foregroundStyle(Look.text2)
            } else {
              StatusSwitch(cell: cell, status: member.status, label: "Status for \(member.name)", model: model)
              HouseMenu {
                Button(Labels.gradeSeparately) { model.gradeSeparately(cell) }
              } label: {
                Image(systemName: "ellipsis")
              }
              .menuKind(.more).menuIndicator(.hidden).fixedSize()
              .accessibilityLabel("More for \(member.name)")
            }
          }
          .padding(.leading, Look.space3)
          .padding(.trailing, Look.space2)
          .frame(minHeight: 40)
          .background(Look.overlayHover, in: .rect(cornerRadius: 10))
        }
      }
    }
  }
}

/// "Graded Separately From Group 1", and the way back.
struct BlockApart: View {
  let block: Rules.WorkBlock
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    if !block.separateFrom.isEmpty {
      HStack(spacing: Look.space2) {
        Text(block.separateFrom).fontWeight(.medium).foregroundStyle(Look.text2)
        Button(Labels.backToGroup) {
          let cell = model.cell(id, block.studentId)
          model.act { try await $0.cardBackToGroup(cell, isSure: $1) }
        }
        .buttonStyle(.bare).fontWeight(.semibold).foregroundStyle(Look.link)
      }
      .font(.system(size: Look.textSm))
      .frame(minHeight: 28)
    }
  }
}
