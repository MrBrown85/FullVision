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

  private static let orders = [
    (title: "Roster Order", value: "roster"), (title: "Longest Since Observed", value: "longest"),
  ]
  private static let panel = "panel"

  var body: some View {
    ScrollViewReader { scroll in
      Screen {
        Text("\(sweep.count) of \(sweep.tiles.count) Observed Today").font(.headline).foregroundStyle(Color.ink)
        Switcher(name: "Order", chosen: order, choices: Self.orders)
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], spacing: 8) {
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
    let skipped = sweep.tiles.filter { $0.skipped && !$0.done }.count
    let everyone = sweep.count == sweep.tiles.count
    return Card {
      Text(
        everyone
          ? "Everyone has an observation today"
          : "No one left. \(skipped) \(skipped == 1 ? "student" : "students") skipped for today."
      )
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
    if tile.skipped { await teacher.engine.setSkipped(tile.id, false, in: cid) }
    let ids = await teacher.saveObservation(draft)
    let first = tile.full.split(separator: " ").first.map(String.init) ?? tile.name
    notice = UndoNotice(text: "Saved for \(first)") {
      for id in ids where !id.isEmpty { await teacher.deleteObservation(id, of: tile.id) }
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
        Text(tile.name).lineLimit(2).multilineTextAlignment(.center)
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
