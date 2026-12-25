import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// At the foot of a card: how many follow-ups there are, and the list once that is pressed (web/FollowUps.tsx).
struct CardFollowUps: View {
  let card: Rules.NoteCard
  let acts: NoteActs
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    let shown = card.followUps
    let isOpen = acts.isListOpen(card)
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 10) {
        if !shown.summary.isEmpty {
          HStack(spacing: 5) {
            Image(systemName: "chevron.down")
              .imageScale(.small)
              .rotationEffect(.degrees(isOpen ? 0 : -90))
              .animation(isStill ? nil : .easeOut(duration: Look.durationNormal), value: isOpen)
              .frame(width: 10)
            Text(shown.summary).monospacedDigit()
          }
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .accessibilityHidden(true)
          .overlay { FoldButton(name: shown.summary, isOpen: isOpen) { acts.toggleList(card) } }
        }
        if shown.isResolved { Resolved() }
        AddChip(name: Labels.followUp) { acts.followUp(card, nil) }
      }
      if isOpen, !shown.list.isEmpty {
        FollowUpList(list: shown.list, isCovered: acts.isCovered(card)) { acts.followUp(card, $0) }
          .modifier(Unfolds())
      }
    }
    .padding(.top, Look.space2)
  }
}

/// In the edit window. What is saved here stays, whatever becomes of the edit.
struct FollowUpsPanel: View {
  let shown: Rules.FollowUpsShown
  let isCovered: Bool
  /// Opens one, or a new one.
  let open: (Door.FollowUpId?) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 10) {
        Text(Labels.followUps).font(.system(size: Look.textSm, weight: .semibold)).accessibilityAddTraits(.isHeader)
        if shown.isResolved { Resolved() }
        AddChip(name: Labels.followUp) { open(nil) }
      }
      if shown.list.isEmpty {
        Text(Labels.noFollowUps).font(.system(size: Look.textSm)).foregroundStyle(Look.text3)
      } else {
        FollowUpList(list: shown.list, isCovered: isCovered, open: open)
      }
    }
  }
}

private struct Resolved: View {
  var body: some View {
    Text(Labels.resolved)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(Look.score3)
      .padding(.horizontal, 7)
      .padding(.vertical, 1)
      .overlay { Capsule().strokeBorder(Look.score3) }
      .fixedSize()
      .help(Labels.resolvedTip)
  }
}

/// Each day, what happened and the words, the oldest first. A press opens it.
private struct FollowUpList: View {
  let list: [Rules.FollowUpShown]
  /// The note's own words wait for Show, so these do too.
  let isCovered: Bool
  let open: (Door.FollowUpId?) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(list) { one in
        FollowUpLine {
          open(one.id)
        } inside: {
          HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
            Text(one.day).monospacedDigit().foregroundStyle(Look.text3).frame(minWidth: 46, alignment: .leading)
            if !one.name.isEmpty {
              Text(one.name).fontWeight(.semibold)
                .foregroundStyle(one.kind == .resolved ? Look.score3 : Look.text).fixedSize()
            }
            if isCovered {
              Text(Shared.hidden).italic().foregroundStyle(Look.text2)
            } else {
              Text(one.text).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
          }
          .font(.system(size: Look.textSm))
          .multilineTextAlignment(.leading)
          .padding(.horizontal, 6)
          .padding(.vertical, Look.space1)
        }
      }
    }
    .padding(.leading, Look.space3)
    .overlay(alignment: .leading) { Look.border.frame(width: 2) }
    .padding(.leading, Look.space1)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.followUps)
  }
}

/// Tinted under the pointer.
private struct FollowUpLine<Inside: View>: View {
  let press: () -> Void
  @ViewBuilder let inside: Inside
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      inside
        .background(isOver ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radiusXs))
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { isOver = $0 }
  }
}
