import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Every student: rows in Column, cards in Grid (features/add-work/web/Students.tsx).
struct WorkRows: View {
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  @Environment(\.accessibilityReduceMotion) private var isStill

  /// Student, Work to Add and Already In, by their shares of the room.
  static let shares: [CGFloat] = [0.9, 2.4, 1.5]
  /// A file set on another student goes there from where it was (web/useGlide.ts).
  @Namespace private var files

  var body: some View {
    let rows = shown.page.rows
    Group {
      if shown.layout == .grid {
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: 260), spacing: Look.space4, alignment: .top)], alignment: .leading,
          spacing: Look.space4
        ) {
          ForEach(Self.classes(rows), id: \.first?.key) { rows in
            Section {
              ForEach(rows, id: \.key) { WorkTile(row: $0, shown: shown, model: model) }
            } header: {
              if let name = rows.first?.heading, !name.isEmpty {
                heading(name).frame(maxWidth: .infinity, alignment: .leading)
              }
            }
          }
        }
        .padding(Look.space4)
      } else {
        LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
          Section {
            ForEach(rows, id: \.key) { row in
              if !row.heading.isEmpty {
                heading(row.heading)
                  .padding(.horizontal, Look.space4).padding(.top, Look.space3).padding(.bottom, Look.space2)
                  .frame(maxWidth: .infinity, alignment: .leading)
                  .background(Look.bg)
              }
              WorkLine(row: row, shown: shown, model: model)
              Look.dividerSubtle.frame(height: 0.5)
            }
          } header: {
            Shares(Self.shares) {
              Text(Labels.student)
              Text(Labels.workToAdd)
              Text(Labels.alreadyIn)
            }
            .font(.system(size: Look.textXs, weight: .bold))
            .foregroundStyle(Look.text3)
            .padding(.horizontal, Look.space4)
            .padding(.vertical, Look.space2)
            .background(Look.surface)
            .overlay(alignment: .bottom) { Look.dividerHeavy.frame(height: 0.5) }
          }
        }
      }
    }
    .environment(\.filesGlide, isStill ? nil : files)
    .animation(Look.easeOut(isStill ? 0.15 : 0.2), value: rows.map { $0.own.files.map(\.id) })
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.students)
  }

  /// The students of each class together: a class starts where a row has its name.
  private static func classes(_ rows: [Rules.WorkRow]) -> [[Rules.WorkRow]] {
    rows.reduce(into: []) { classes, row in
      if classes.isEmpty || !row.heading.isEmpty { classes.append([]) }
      classes[classes.count - 1].append(row)
    }
  }

  private func heading(_ name: String) -> some View {
    Text(name).font(.system(size: Look.textMd, weight: .bold))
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
            .clipShape(.rect(cornerRadius: Look.radiusXs))
            .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.border) }
        }
        .buttonStyle(.bare)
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
        .strokeBorder(Look.dividerMedium)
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
        Text(row.own.alreadyIn).font(.system(size: Look.textSm)).foregroundStyle(Look.text3)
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
      Segments(
        spot.choicesFor,
        selection: Binding<Rules.Choice?> {
          spot.chosen
        } set: { choice in
          guard let choice else { return }
          model.act { try await $0.workChosen(row.studentId, forId: spot.forId, choice: choice) }
        }, wraps: true
      ) {
        ForEach(spot.choices, id: \.id) { Text($0.name).tag(Optional($0.id)) }
      }
      .labelsHidden()
      .controlSize(.small)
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
  @State private var isOver = false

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
        if row.isReading { Text(Labels.reading).font(.system(size: Look.textXs)).foregroundStyle(Look.text3) }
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
          .toggleStyle(PressedToggle())
          .accessibilityLabel("\(Labels.onPaper), \(row.name)")
        }
      }
      SpotSaid(spot: row.own, row: row, model: model)
      if !row.note.isEmpty { note(row.note) }
      ForEach(row.late, id: \.assessmentId) { spot in
        Look.dividerMedium.frame(height: 0.5)
        if hasPicture { files(spot) }
        Wrapping(across: Look.space2, down: Look.space2) {
          if !hasPicture { files(spot) }
          if !spot.alreadyIn.isEmpty {
            Text(spot.alreadyIn).font(.system(size: Look.textXs)).foregroundStyle(Look.text3)
          }
          WorkChoices(spot: spot, row: row, model: model)
        }
        SpotSaid(spot: spot, row: row, model: model)
      }
      if !row.late.isEmpty { Text(Labels.lateHint).font(.system(size: Look.textXs)).foregroundStyle(Look.text3) }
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
        .foregroundStyle(held != nil ? Look.link : isOver ? Look.text : Look.text3)
        .padding(.horizontal, isFirst ? 10 : Look.space3)
        .frame(minWidth: isFirst ? 160 : 0, maxWidth: isFirst ? .infinity : nil, minHeight: isFirst ? 38 : 32)
        .background {
          let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
          shape.fill(held == nil ? Look.bg : Look.activeLight)
            .strokeBorder(
              held != nil ? Look.active : isOver ? Look.text3 : Look.border,
              style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
        }
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .accessibilityLabel(row.spoken)
  }

  private func files(_ spot: Rules.SpotShown) -> some View {
    ForEach(spot.files, id: \.id) {
      PlacedFile(file: $0, spot: spot, row: row, shown: shown, model: model, hasPicture: hasPicture)
    }
  }

  private func note(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.danger)
      .fixedSize(horizontal: false, vertical: true).spoken(words)
  }
}

/// How the last try went: still going, or why not, with Try Again when that is all there is to do.
private struct SpotSaid: View {
  let spot: Rules.SpotShown
  let row: Rules.WorkRow
  let model: AddWorkModel

  var body: some View {
    if spot.isAdding { Text(Labels.adding).font(.system(size: Look.textSm)).foregroundStyle(Look.text3) }
    if !spot.said.isEmpty {
      Text(spot.said).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.danger)
        .fixedSize(horizontal: false, vertical: true).spoken(spot.said)
    }
    if let again = spot.tryAgain {
      Button(Labels.tryAgain) { model.addAgain(row.studentId, for: spot.forId) }.controlSize(.small)
        .disabled(again.isOff)
        .accessibilityLabel("\(Labels.tryAgain), \(row.name)")
    }
  }
}
