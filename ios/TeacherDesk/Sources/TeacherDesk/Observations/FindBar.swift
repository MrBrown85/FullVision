import AppKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// One row over the feed: Search with Filter at its end, Show, then a chip for each filter that is on (web/FindBar.tsx).
struct FindBar: View {
  let model: ObservationsModel
  @FocusState private var isSearching: Bool
  @FocusState private var isOnFilter: Bool
  @State private var isOpen = false
  @State private var isOverFilter = false

  private var hasConcernsOnly: Bool { model.filters.openConcerns }

  var body: some View {
    Wrapping(across: Look.space2, down: Look.space2, fillsLast: true) {
      search
      show
      FilterChips(chips: chips, toFilter: toFilter)
    }
    .focusedSceneValue(\.findStudents) { isSearching = true }
    .onChange(of: model.cardsGone) { if !isSearching { toFilter() } }
  }

  /// Without the Mac's Keyboard Navigation no button takes the keyboard, and asking would send it to the note box.
  private func toFilter() { if NSApp.isFullKeyboardAccessEnabled { isOnFilter = true } }

  private var search: some View {
    TextField(Labels.search, text: Bindable(model).search)
      .textFieldStyle(.search(button: Look.controlH))
      .frame(width: 280)
      .focused($isSearching)
      .onExitCommand { model.search = "" }
      .accessibilityLabel(Labels.searchObservations)
      .overlay(alignment: .trailing) {
        HStack(spacing: 0) {
          if !model.search.isEmpty {
            ClearSearch {
              model.search = ""
              isSearching = true
            }
          }
          filter.focused($isOnFilter)
        }
      }
  }

  private var filter: some View {
    let isOn = model.shown?.isFiltered == true
    let shape = UnevenRoundedRectangle(bottomTrailingRadius: Look.radiusSm, topTrailingRadius: Look.radiusSm)
    return Button {
      isOpen = true
    } label: {
      Image(systemName: "line.3.horizontal.decrease")
        .font(.system(size: Look.textBase, weight: .medium))
        .foregroundStyle(isOn ? Look.link : Look.text)
        .frame(width: Look.controlH, height: Look.controlH)
        .background(
          isOn ? Look.active.opacity(0.14) : isOverFilter ? Look.controlFillHover : .clear, in: shape
        )
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOverFilter = $0 }
    .help(Labels.filter)
    .accessibilityLabel(Labels.filter)
    .popover(isPresented: $isOpen, arrowEdge: .bottom) { FindPanel(model: model) }
  }

  /// All does nothing when it is on. Open Concerns, pressed again, lets go.
  private var show: some View {
    Segments(
      Labels.show,
      selection: Binding {
        hasConcernsOnly
      } set: { isConcerns in
        if isConcerns { model.flipConcerns() } else { model.showAll() }
      }
    ) {
      Text(Labels.all).tag(false)
      HStack(spacing: 6) {
        Text(Labels.openConcerns)
        // Its room is kept when there are none, so the row stays still.
        let count = model.shown?.feed.concerns ?? 0
        Text("\(Int(count))")
          .font(.system(size: Look.textXs, weight: .bold))
          .monospacedDigit()
          .foregroundStyle(Look.demoPillText)
          .padding(.horizontal, 5)
          .frame(minWidth: 18, minHeight: 18)
          .background(Look.demoPillBg, in: .capsule)
          .opacity(count > 0 ? 1 : 0)
          .accessibilityHidden(count == 0)
      }
      .help(hasConcernsOnly ? Labels.showingConcerns : Labels.showConcerns)
      .onHover { rest($0) }
      .tag(true)
    }
    .labelsHidden()
    .fixedSize()
  }

  private func rest(_ isOn: Bool) { model.isPreviewing = isOn && !hasConcernsOnly }

  private var chips: [FilterChips.Chip] {
    (model.shown?.chips ?? []).map { chip in
      FilterChips.Chip(
        key: chip.key.rawValue, text: chip.text, tip: Labels.removeFilter,
        spoken: "\(Labels.removeFilter): \(chip.text)"
      ) { model.filter { try await $0.withoutChip($1, key: chip.key) } }
    }
  }
}
