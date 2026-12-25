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
  @FocusState private var at: CardFocus?
  @State private var keys: CardKeyboard

  init(card: Rules.WorkCard, model: AssignmentsModel) {
    (self.card, self.model) = (card, model)
    _keys = State(initialValue: CardKeyboard(card: card.key))
  }

  private struct Asked: Equatable {
    let read: AssignmentsModel.Asked
    let ask: Rules.WorkAsked?
    let students: [Door.StudentId]?
  }

  var body: some View {
    let asked = Asked(read: model.readFor, ask: model.page?.asked, students: card.students)
    VStack(alignment: .leading, spacing: Look.space3) {
      if let open = model.grading[card.id] {
        content(open)
      } else {
        ProgressView().frame(maxWidth: .infinity)
      }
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
    if let table = open.benchmark {
      BenchmarkPart(table: table, id: card.id, model: model, at: $at, keys: keys)
    } else if open.kind == .levels {
      // Lazy: a class of thirty has hundreds of levels to press.
      LazyVStack(alignment: .leading, spacing: Look.space3) {
        ForEach(open.blocks, id: \.[in: keys.card]) {
          BlockPart(block: $0, open: open, id: card.id, model: model, at: $at, keys: keys)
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
    HStack(spacing: Look.space2) {
      if !one.mark.isEmpty { Chip(words: one.mark, ink: Look.demoPillText, fill: Look.demoPillBg) }
      Text(one.words)
      if !one.stillSees.isEmpty { Text(one.stillSees).foregroundStyle(Look.text2) }
      if one.canReturn { Button(Labels.returnOne, systemImage: "paperplane") { model.returnOne(id) } }
    }
    .font(.system(size: Look.textSm))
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
    HStack(spacing: 2) {
      ForEach(statuses, id: \.self) { each in
        let isOn = status == each
        Button {
          model.setStatus(each, on: cell)
        } label: {
          Text(Self.name(each))
            .font(.system(size: Look.textXs, weight: isOn ? .bold : .medium))
            .foregroundStyle(isOn ? Look.onMark : Look.text2)
            .padding(.horizontal, Look.space2)
            .frame(minHeight: 22)
            .background(isOn ? Self.fill(each) : .clear, in: .rect(cornerRadius: Look.radiusXs))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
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

  private static func fill(_ status: Door.Status) -> Color {
    switch status {
    case .missing: Look.score1Dark
    case .excused: Look.accentPurple
    case .late: Look.markLate
    }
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
    TextField(
      "Overall comment, \(block.name)",
      text: Binding {
        model.boxes.text(in: box, saved: block.comment)
      } set: {
        model.boxes.type($0, in: box, saved: block.comment, rests: .milliseconds(800))
      }, prompt: Text("Add an overall comment for \(block.called)"), axis: .vertical
    )
    .lineLimit(1...6)
    .textFieldStyle(.roundedBorder)
    .modifier(TakesKeyboard(place: .box(box), at: at, keys: keys))
    .onSubmit(next)
    .onExitCommand { at.wrappedValue = nil }
    .accessibilityLabel("Overall comment, \(block.name)")
  }
}

/// Whose it is: the mark that a grade waits or is returned, whether its rubric was printed, and the way to the work.
struct BlockMarks: View {
  let block: Rules.WorkBlock
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    if !block.mark.isEmpty { mark(block.mark, isDraft: block.isDraft) }
    if !block.printed.isEmpty { mark(block.printed, isDraft: block.isChanged) }
    if block.work != .none {
      let isSee = block.work == .see
      let name = isSee ? Labels.seeWork : "Attach Work for \(block.called)"
      Button {
        model.grade(id, from: block.studentId)
      } label: {
        Image(systemName: isSee ? "tray.full" : "plus")
      }
      .buttonStyle(.borderless)
      .help(name)
      .accessibilityLabel(isSee ? "\(name), \(block.called)" : name)
    }
  }

  private func mark(_ words: String, isDraft: Bool) -> some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(isDraft ? Look.demoPillText : Look.text2)
      .padding(.horizontal, isDraft ? Look.space2 : 0)
      .padding(.vertical, 2)
      .background(isDraft ? Look.demoPillBg : .clear, in: .capsule)
      .fixedSize()
  }
}

/// Who is in a group, each with their own status and Grade Separately, and the way back for one graded apart.
struct BlockPeople: View {
  let block: Rules.WorkBlock
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    ForEach(block.members, id: \.studentId) { member in
      let cell = model.cell(id, member.studentId)
      HStack(spacing: Look.space2) {
        Text(member.name).frame(width: 180, alignment: .leading)
        if member.isSeparate {
          Text(Labels.gradedSeparately).foregroundStyle(Look.text2)
        } else {
          StatusSwitch(cell: cell, status: member.status, label: "Status for \(member.name)", model: model)
          Menu {
            Button(Labels.gradeSeparately) { model.gradeSeparately(cell) }
          } label: {
            Image(systemName: "ellipsis")
          }
          .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
          .accessibilityLabel("More for \(member.name)")
        }
      }
      .font(.system(size: Look.textSm))
    }
    if !block.separateFrom.isEmpty {
      HStack(spacing: Look.space2) {
        Text(block.separateFrom).foregroundStyle(Look.text2)
        Button(Labels.backToGroup) {
          let cell = model.cell(id, block.studentId)
          model.act { try await $0.cardBackToGroup(cell, isSure: $1) }
        }
        .buttonStyle(.plain).foregroundStyle(Look.link)
      }
      .font(.system(size: Look.textSm))
    }
  }
}
