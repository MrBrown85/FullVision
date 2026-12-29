import FullVisionKit
import SwiftUI
import TeacherKit

/// Sweep (teacher-mobile/sweep.ts): down the class with a tap or two each. A student is done when they have any
/// observation dated today; Skip is kept on the phone for the day.
struct SweepView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var sweep: Rules.Sweep?
  @State private var starters: Rules.PhoneStarters?
  @State private var current: Door.StudentId?
  @State private var finished = false
  @State private var notice: UndoNotice?
  @ScaledMetric private var tileWidth: CGFloat = 100

  private static let orders = [
    (title: "Roster Order", value: Rules.SweepOrder.roster), (title: "Longest Since Observed", value: .longest),
  ]
  private static let panel = "panel"

  var body: some View {
    ScrollViewReader { scroll in
      Screen {
        Text(sweep?.heading ?? "").font(.headline).foregroundStyle(Color.ink)
        Switcher(name: "Order", chosen: order, choices: Self.orders)
        LazyVGrid(columns: [GridItem(.adaptive(minimum: tileWidth), spacing: 8)], spacing: 8) {
          ForEach(sweep?.tiles ?? []) { tile in
            SweepTileView(tile: tile, isCurrent: tile.id == current) { (current, finished) = (tile.id, false) }
          }
        }
        panelOrEnd.id(Self.panel)
      }
      .onChange(of: current) {
        if current != nil { withAnimation(still ? nil : .snappy) { scroll.scrollTo(Self.panel, anchor: .top) } }
      }
    }
    .navigationTitle("Sweep").navigationBarTitleDisplayMode(.inline)
    .task(id: teacher.version) { await load() }
    .undoBar($notice)
  }

  private var order: Binding<Rules.SweepOrder> {
    Binding(
      get: { sweep?.order ?? .roster },
      set: { value in
        guard let openClass = teacher.openClass else { return }
        Task {
          try? await teacher.door.rules.sweepOrdered(openClass, order: value)
          await load()
        }
      })
  }

  @ViewBuilder private var panelOrEnd: some View {
    if finished {
      finishedCard
    } else if sweep?.tiles.isEmpty == true {
      ContentUnavailableView("No Students in This Class", systemImage: "person.slash")
    } else if let tile = sweep?.tiles.first(where: { $0.id == current }) {
      SweepPanel(tile: tile, plain: starters, save: { await save($0, tile) }, skip: { await skip(tile) }).id(tile.id)
    }
  }

  private var finishedCard: some View {
    Card {
      Text(sweep?.ending ?? "")
        .font(.title3.bold()).foregroundStyle(Color.ink).padding(.bottom, 12)
      BigButton("Done", systemImage: "checkmark", prominent: true) { dismiss() }
    }
  }

  private func load() async {
    guard let openClass = teacher.openClass else { return }
    starters = await teacher.starters() ?? starters
    sweep = (try? await teacher.door.rules.readSweep(openClass)) ?? sweep
  }

  private func advance(from tile: Rules.SweepTile) async {
    guard let openClass = teacher.openClass else { return }
    await load()
    let next = (try? await teacher.door.rules.nextInSweep(openClass, after: tile.id)) ?? nil
    (current, finished) = (next, next == nil)
  }

  private func save(_ words: Door.NewStarter, _ tile: Rules.SweepTile) async {
    // A save that did not go through leaves the panel as it is, words and all.
    guard let posted = await teacher.post(words, for: tile.id) else { return }
    guard let id = posted.id else {
      if !posted.problem.isEmpty { notice = UndoNotice(text: posted.problem) }
      return
    }
    if tile.isSkipped { await setSkipped(tile, false) }
    notice = UndoNotice(text: "Saved for \(tile.shortName)") {
      await teacher.takeBack(id, from: tile.id)
      if finished { (current, finished) = (tile.id, false) }
    }
    await advance(from: tile)
  }

  private func skip(_ tile: Rules.SweepTile) async {
    await setSkipped(tile, !tile.isSkipped)
    if tile.isSkipped { await load() } else { await advance(from: tile) }
  }

  private func setSkipped(_ tile: Rules.SweepTile, _ isSkipped: Bool) async {
    guard let openClass = teacher.openClass else { return }
    try? await teacher.door.rules.skippedInSweep(openClass, studentId: tile.id, isSkipped: isSkipped)
  }
}

private struct SweepTileView: View {
  let tile: Rules.SweepTile
  let isCurrent: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      HStack(spacing: 4) {
        if tile.isDone { Image(systemName: "checkmark").foregroundStyle(Color(hex: 0x2E7D32)) }
        Text(tile.tile).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
          .foregroundStyle(tile.isSkipped && !tile.isDone ? Color.ink2 : Color.ink)
          .strikethrough(tile.isSkipped && !tile.isDone)
      }
      .font(.subheadline.weight(isCurrent ? .bold : .regular))
      .padding(6).frame(maxWidth: .infinity, minHeight: 44)
      .background(tile.isDone ? Color.said : .white, in: .rect(cornerRadius: 12))
      .overlay {
        RoundedRectangle(cornerRadius: 12).stroke(
          isCurrent ? Color.action : Color.hairline, lineWidth: isCurrent ? 2 : 1)
      }
    }
    .buttonStyle(.plain)
    .accessibilityLabel(tile.tile + (tile.isDone ? ", observed today" : tile.isSkipped ? ", skipped" : ""))
    .accessibilityAddTraits(isCurrent ? .isSelected : [])
  }
}
