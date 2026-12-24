import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Every student: rows in Column, cards in Grid (features/add-work/web/Students.tsx).
struct WorkRows: View {
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  @Environment(\.accessibilityReduceMotion) private var isStill

  /// Student, Work to Add and Already In, by their shares of the room.
  static let shares: [CGFloat] = [0.9, 2.3, 1.7]

  var body: some View {
    let rows = shown.page.rows
    Group {
      if shown.layout == .grid {
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: 280), spacing: Look.space3, alignment: .top)], alignment: .leading,
          spacing: Look.space3
        ) {
          ForEach(rows, id: \.key) { row in
            if !row.heading.isEmpty { heading(row.heading).gridCellColumns(4) }
            WorkTile(row: row, shown: shown, model: model)
          }
        }
        .padding(Look.space4)
      } else {
        LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
          Section {
            ForEach(rows, id: \.key) { row in
              if !row.heading.isEmpty { heading(row.heading).padding(.horizontal, Look.space4) }
              WorkLine(row: row, shown: shown, model: model)
              Divider()
            }
          } header: {
            Shares(Self.shares) {
              Text(Labels.student)
              Text(Labels.workToAdd)
              Text(Labels.alreadyIn)
            }
            .font(.system(size: Look.textXs, weight: .semibold))
            .foregroundStyle(Look.text2)
            .padding(.horizontal, Look.space4)
            .padding(.vertical, Look.space2)
            .background(Look.surface2)
          }
        }
      }
    }
    // A moved file goes to its new row.
    .animation(isStill ? .easeInOut(duration: 0.1) : .easeOut(duration: 0.2), value: rows.map(\.own.files.count))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.students)
  }

  private func heading(_ name: String) -> some View {
    Text(name).font(.system(size: Look.textMd, weight: .bold)).padding(.top, Look.space3)
      .accessibilityAddTraits(.isHeader)
  }
}

/// Columns that share the room by their weights, each as wide in every row.
struct Shares: Layout {
  private let shares: [CGFloat]
  private static let gap = Look.space4

  init(_ shares: [CGFloat]) { self.shares = shares }

  private func widths(_ room: CGFloat) -> [CGFloat] {
    let all = max(0, room - Self.gap * CGFloat(shares.count - 1))
    let sum = shares.reduce(0, +)
    return shares.map { all * $0 / sum }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let room = proposal.width ?? 900
    let tall = zip(subviews, widths(room)).map { $0.sizeThatFits(ProposedViewSize(width: $1, height: nil)).height }
    return CGSize(width: room, height: tall.max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    var left = bounds.minX
    for (view, width) in zip(subviews, widths(bounds.width)) {
      view.place(
        at: CGPoint(x: left, y: bounds.midY), anchor: .leading, proposal: ProposedViewSize(width: width, height: nil))
      left += width + Self.gap
    }
  }
}

/// One student in Column: the files placed on them, and what they have in.
private struct WorkLine: View {
  let row: Rules.WorkRow
  let shown: Rules.AddWorkShown
  let model: AddWorkModel

  var body: some View {
    let isOver = model.over?.student == row.studentId
    Shares(WorkRows.shares) {
      Text(row.name).font(.system(size: Look.textBase, weight: .semibold))
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      WorkToAdd(row: row, shown: shown, model: model, hasPicture: false)
        .frame(maxWidth: .infinity, alignment: .leading)
      AlreadyIn(row: row, model: model).frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
    .frame(minHeight: 54)
    .background(isOver ? Look.activeLight : .clear)
    .contentShape(.rect)
    .onDrop(of: WorkDrop.types, delegate: WorkDrop(row: row, model: model))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.name)
  }
}

/// One student in Grid, with the first page large.
private struct WorkTile: View {
  let row: Rules.WorkRow
  let shown: Rules.AddWorkShown
  let model: AddWorkModel

  var body: some View {
    let isOver = model.over?.student == row.studentId
    VStack(alignment: .leading, spacing: Look.space2) {
      if let first = row.own.files.first {
        Button {
          model.see(first.id, named: first.name)
        } label: {
          SheetPicture(address: model.looks(of: first.id).first?.photo, model: model)
            .frame(maxWidth: .infinity).frame(height: 190)
            .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(row.shortName)’s first page")
      }
      Text(row.name).font(.system(size: Look.textBase, weight: .semibold))
      WorkToAdd(row: row, shown: shown, model: model, hasPicture: !row.own.files.isEmpty)
      AlreadyIn(row: row, model: model)
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .background {
      RoundedRectangle(cornerRadius: Look.radiusXl).fill(isOver ? Look.activeLight : Look.surface)
        .strokeBorder(isOver ? Look.active : Look.dividerMedium)
    }
    .onDrop(of: WorkDrop.types, delegate: WorkDrop(row: row, model: model))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.name)
  }
}

private struct AlreadyIn: View {
  let row: Rules.WorkRow
  let model: AddWorkModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if !row.own.alreadyIn.isEmpty {
        Text(row.own.alreadyIn).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      WorkChoices(spot: row.own, row: row, model: model)
    }
  }
}

/// What to do where work is in already, once a file is placed. Nothing is lit until the teacher has chosen, when they must.
private struct WorkChoices: View {
  let spot: Rules.SpotShown
  let row: Rules.WorkRow
  let model: AddWorkModel

  var body: some View {
    if !spot.choices.isEmpty {
      Wrapping(across: Look.space1, down: Look.space1) {
        ForEach(spot.choices, id: \.id) { choice in
          Toggle(
            choice.name,
            isOn: Binding {
              spot.chosen == choice.id
            } set: { _ in
              model.act { try await $0.workChosen(row.studentId, forId: spot.forId, choice: choice.id) }
            }
          )
          .toggleStyle(.button)
        }
      }
      .controlSize(.small)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(spot.choicesFor)
      if !spot.warning.isEmpty {
        Text(spot.warning).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.danger)
      }
    }
  }
}

/// One student's files, and where to put more. In Column and in Grid alike.
private struct WorkToAdd: View {
  let row: Rules.WorkRow
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  let hasPicture: Bool
  @State private var isChoosing = false

  private var held: String? {
    guard let over = model.over, over.student == row.studentId else { return nil }
    return over.isMove ? row.moveHere : row.addHere
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      // In a card each file has the card's width, and what can be done with it goes under its name.
      if hasPicture { files(row.own) }
      Wrapping(across: Look.space2, down: Look.space2) {
        if !hasPicture { files(row.own) }
        if row.isReading { Text(Labels.reading).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
        if row.paper == .set, held == nil {
          Text(Labels.paperSet).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).frame(minHeight: 32)
        } else {
          chooser
        }
        if let paper = row.paper {
          Toggle(
            Labels.onPaper,
            isOn: Binding {
              paper == .set
            } set: { _ in
              model.act { [row] in try await $0.paperDid(.press, studentId: row.studentId) }
            }
          )
          .toggleStyle(.button)
          .accessibilityLabel("\(Labels.onPaper), \(row.name)")
        }
      }
      SpotSaid(spot: row.own, row: row, model: model)
      if !row.note.isEmpty { note(row.note) }
      ForEach(row.late, id: \.assessmentId) { spot in
        Divider()
        if hasPicture { files(spot) }
        Wrapping(across: Look.space2, down: Look.space2) {
          if !hasPicture { files(spot) }
          if !spot.alreadyIn.isEmpty {
            Text(spot.alreadyIn).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
          }
          WorkChoices(spot: spot, row: row, model: model)
        }
        SpotSaid(spot: spot, row: row, model: model)
      }
      if !row.late.isEmpty { Text(Labels.lateHint).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
    }
    .fileImporter(
      isPresented: $isChoosing, allowedContentTypes: WorkDrop.chosen, allowsMultipleSelection: true
    ) {
      if case .success(let files) = $0 { model.give(files, to: row.studentId) }
    }
  }

  private var chooser: some View {
    let isFirst = row.own.files.isEmpty && !row.isReading
    return Button {
      isChoosing = true
    } label: {
      Text(held ?? row.choose)
        .font(.system(size: Look.textSm, weight: held == nil ? .regular : .bold))
        .foregroundStyle(held == nil ? Look.text2 : Look.link)
        .padding(.horizontal, Look.space3)
        .frame(minWidth: isFirst ? 260 : 0, minHeight: isFirst ? 36 : 30)
        .background {
          let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
          shape.fill(held == nil ? Look.bg : Look.activeLight)
            .strokeBorder(held == nil ? Look.border : Look.active, style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
        }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(row.spoken)
  }

  private func files(_ spot: Rules.SpotShown) -> some View {
    ForEach(spot.files, id: \.id) {
      PlacedFile(file: $0, spot: spot, row: row, shown: shown, model: model, hasPicture: hasPicture)
    }
  }

  private func note(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textSm)).foregroundStyle(Look.danger)
      .fixedSize(horizontal: false, vertical: true).spoken(words)
  }
}

/// How the last try went: still going, or why not, with Try Again when that is all there is to do.
private struct SpotSaid: View {
  let spot: Rules.SpotShown
  let row: Rules.WorkRow
  let model: AddWorkModel

  var body: some View {
    if spot.isAdding { Text(Labels.adding).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    if !spot.said.isEmpty {
      Text(spot.said).font(.system(size: Look.textSm)).foregroundStyle(Look.danger)
        .fixedSize(horizontal: false, vertical: true).spoken(spot.said)
    }
    if let again = spot.tryAgain {
      Button(Labels.tryAgain) { model.addAgain(row.studentId, for: spot.forId) }.controlSize(.small)
        .disabled(again.isOff)
        .accessibilityLabel("\(Labels.tryAgain), \(row.name)")
    }
  }
}

/// A file on a student, to drag to another, move by a menu, set For another assessment or take off.
private struct PlacedFile: View {
  let file: Rules.FileShown
  let spot: Rules.SpotShown
  let row: Rules.WorkRow
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  let hasPicture: Bool

  var body: some View {
    HStack(alignment: .top, spacing: Look.space2) {
      if !hasPicture { SeeFile(id: file.id, name: file.name, model: model) }
      VStack(alignment: .leading, spacing: 1) {
        Text(file.name).font(.system(size: Look.textSm, weight: .semibold)).lineLimit(1).help(file.name)
        Text(file.pages).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        // In a card there is no room for these beside the name.
        if hasPicture { ways }
      }
      .frame(maxWidth: hasPicture ? .infinity : 150, alignment: .leading)
      .fixedSize(horizontal: !hasPicture, vertical: true)
      if !hasPicture { ways }
      TakeOff(id: file.id, name: file.name, model: model)
    }
    .padding(Look.space1)
    .background { RoundedRectangle(cornerRadius: Look.radiusSm).fill(Look.surface).strokeBorder(Look.border) }
    .onDrag { WorkDrop.hold(file.id, from: row.studentId, in: model) }
  }

  private var ways: some View {
    Wrapping(across: Look.space2, down: Look.space1) {
      if row.forChoices.count > 1 { forWhich }
      Menu(Labels.moveTo) {
        ForEach(shown.page.rows.filter { $0.studentId != row.studentId }, id: \.key) { other in
          Button(other.className.isEmpty ? other.name : "\(other.name) · \(other.className)") {
            model.act { [file] in try await $0.fileDid(.move, fileId: file.id, to: other.studentId.rawValue) }
          }
        }
      }
      .menuStyle(.button).buttonStyle(.borderless).controlSize(.small).fixedSize()
      .accessibilityLabel("\(Labels.moveTo) \(file.name)")
    }
  }

  private var forWhich: some View {
    Picker(
      Labels.for,
      selection: Binding {
        spot.assessmentId
      } set: { to in
        model.act { [file] in try await $0.fileDid(.setFor, fileId: file.id, to: to.rawValue) }
      }
    ) { ForEach(row.forChoices, id: \.id) { Text($0.name).tag($0.id) } }
    .controlSize(.small)
    .frame(maxWidth: 190)
    .fixedSize()
    .accessibilityLabel("Which assessment \(file.name) is for")
  }
}
