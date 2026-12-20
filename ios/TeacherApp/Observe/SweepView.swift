import FullVisionKit
import SwiftUI

/// Sweep (teacher-mobile/sweep.ts): down the class with a tap or two each. A student is done when they have any
/// observation dated today; Skip is kept on the phone for the day.
struct SweepView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var sweep = SweepState()
  @State private var starters = Starters()
  @State private var current: String?
  @State private var finished = false
  @State private var notice: UndoNotice?
  @ScaledMetric private var tileWidth: CGFloat = 100

  private static let orders = [
    (title: "Roster Order", value: "roster"), (title: "Longest Since Observed", value: "longest"),
  ]
  private static let panel = "panel"

  var body: some View {
    ScrollViewReader { scroll in
      Screen {
        Text(sweep.heading).font(.headline).foregroundStyle(Color.ink)
        Switcher(name: "Order", chosen: order, choices: Self.orders)
        LazyVGrid(columns: [GridItem(.adaptive(minimum: tileWidth), spacing: 8)], spacing: 8) {
          ForEach(sweep.tiles) { tile in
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

  private var order: Binding<String> {
    Binding(
      get: { sweep.order },
      set: { value in
        Task {
          await teacher.engine.setOrder(value)
          await load()
        }
      })
  }

  @ViewBuilder private var panelOrEnd: some View {
    if finished {
      finishedCard
    } else if sweep.tiles.isEmpty {
      ContentUnavailableView("No Students in This Class", systemImage: "person.slash")
    } else if let tile = sweep.tiles.first(where: { $0.id == current }) {
      SweepPanel(tile: tile, plain: starters, save: { await save($0, tile) }, skip: { await skip(tile) }).id(tile.id)
    }
  }

  private var finishedCard: some View {
    Card {
      Text(sweep.ending)
        .font(.title3.bold()).foregroundStyle(Color.ink).padding(.bottom, 12)
      BigButton("Done", systemImage: "checkmark", prominent: true) { dismiss() }
    }
  }

  private func load() async {
    guard let cid = teacher.classID else { return }
    starters = await teacher.engine.starters() ?? starters
    sweep = await teacher.engine.sweep(cid) ?? sweep
  }

  private func advance(from sid: String) async {
    guard let cid = teacher.classID, let found = await teacher.engine.sweep(cid, after: sid) else { return }
    sweep = found
    (current, finished) = (found.next, found.next == nil)
  }

  private func save(_ draft: ObsDraft, _ tile: SweepTile) async {
    guard let cid = teacher.classID else { return }
    // A save that did not go through leaves the panel as it is, words and all.
    let saved = await teacher.saveObservation(draft)
    guard saved.complete else {
      notice = saved.problem.map { UndoNotice(text: $0) }
      return
    }
    if tile.skipped { await teacher.engine.setSkipped(tile.id, false, in: cid) }
    notice = UndoNotice(text: "Saved for \(tile.first)") {
      for id in saved.ids { await teacher.deleteObservation(id, of: tile.id) }
      if finished { (current, finished) = (tile.id, false) }
    }
    await advance(from: tile.id)
  }

  private func skip(_ tile: SweepTile) async {
    guard let cid = teacher.classID else { return }
    await teacher.engine.setSkipped(tile.id, !tile.skipped, in: cid)
    if tile.skipped { await load() } else { await advance(from: tile.id) }
  }
}

private struct SweepTileView: View {
  let tile: SweepTile
  let isCurrent: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      HStack(spacing: 4) {
        if tile.done { Image(systemName: "checkmark").foregroundStyle(Color(hex: 0x2E7D32)) }
        Text(tile.name).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
          .foregroundStyle(tile.skipped && !tile.done ? Color.ink2 : Color.ink)
          .strikethrough(tile.skipped && !tile.done)
      }
      .font(.subheadline.weight(isCurrent ? .bold : .regular))
      .padding(6).frame(maxWidth: .infinity, minHeight: 44)
      .background(tile.done ? Color.said : .white, in: .rect(cornerRadius: 12))
      .overlay {
        RoundedRectangle(cornerRadius: 12).stroke(
          isCurrent ? Color.action : Color.hairline, lineWidth: isCurrent ? 2 : 1)
      }
    }
    .buttonStyle(.plain)
    .accessibilityLabel(tile.name + (tile.done ? ", observed today" : tile.skipped ? ", skipped" : ""))
    .accessibilityAddTraits(isCurrent ? .isSelected : [])
  }
}
