import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Everything noticed in the class, the newest first, under the day it was observed (web/Observations.tsx).
struct ObservationsFeed: View {
  let model: ObservationsModel
  /// The card with the keyboard.
  @FocusState private var at: String?
  /// Show More was pressed: how many cards there were.
  @State private var before: Int?

  private static let width: CGFloat = 860

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      ScrollView {
        // Not lazy: VoiceOver's list of headings has only the ones that are made.
        VStack(alignment: .leading, spacing: Look.space6) {
          VStack(alignment: .leading, spacing: Look.space3) {
            bar
            FindBar(model: model)
          }
          if let feed = model.shown?.feed { notes(feed) } else { ProgressView().frame(maxWidth: .infinity) }
        }
        .frame(maxWidth: Self.width)
        .padding([.horizontal, .top], Look.space3)
        .padding(.bottom, Look.space8)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .foregroundStyle(Look.text)
    .background(Look.bg)
    .overlay(alignment: .bottom) {
      if let words = model.flagged?.words {
        UndoMessage(words: words) { Task { await model.unflag() } }
          .task {
            try? await Task.sleep(for: .seconds(10))
            if !Task.isCancelled { model.forgetFlagged() }
          }
      }
    }
    .sheet(item: Bindable(model).observing) { note in
      AddObservation(note: note).onDisappear { Task { await model.added(note) } }
    }
    .task(id: model.asked) { try? await model.read() }
    .onChange(of: model.shown) {
      // The keyboard goes to the first of the new ones, on the answer to that press and no later one.
      if let before, model.cards.count > before { at = model.cards[before].key }
      before = nil
    }
    .spoken(model.shown?.feed.empty.flatMap { $0.canTryAgain ? $0.title : nil })
  }

  private var bar: some View {
    HStack {
      Button("+ \(Labels.addObservation)") { Task { await model.add() } }
        .buttonStyle(.borderedProminent)
        .accessibilityLabel(Labels.addObservation)
      Spacer()
      Link(
        Labels.searchAndEdit,
        destination: Today.at("/observations", [URLQueryItem(name: "course", value: model.classId.rawValue)])
      )
      .font(.system(size: Look.textSm, weight: .medium))
      .foregroundStyle(Look.link)
    }
  }

  @ViewBuilder private func notes(_ feed: Rules.Feed) -> some View {
    if let empty = feed.empty {
      nothing(empty)
    } else if feed.days.isEmpty {
      ProgressView().frame(maxWidth: .infinity)
    }
    ForEach(feed.days, id: \.day) { day in
      VStack(alignment: .leading, spacing: Look.space3) {
        HStack(alignment: .firstTextBaseline) {
          Text(day.name)
            .font(.system(size: Look.textBase, weight: .semibold))
            .accessibilityAddTraits(.isHeader)
            .accessibilityHeading(.h2)
          Spacer()
          Text(day.count).font(.system(size: Look.textXs)).monospacedDigit().foregroundStyle(Look.text3)
        }
        .padding(.horizontal, Look.space3)
        ForEach(day.cards, id: \.key) { card in
          ObservationCard(card: card, model: model).focusable().focused($at, equals: card.key)
        }
      }
    }
    if !feed.more.isEmpty {
      HStack(spacing: Look.space3) {
        Text(feed.more).font(.system(size: Look.textSm)).foregroundStyle(Look.text3)
        Button(Labels.showMore) {
          before = model.cards.count
          model.showMore()
        }
      }
      .frame(maxWidth: .infinity)
    }
  }

  private func nothing(_ empty: Rules.EmptyFeed) -> some View {
    VStack(spacing: Look.space1) {
      Text(empty.title).font(.system(size: Look.textMd, weight: .semibold))
      if !empty.hint.isEmpty { Text(empty.hint).font(.system(size: Look.textBase)).foregroundStyle(Look.text2) }
      if empty.canTryAgain {
        Button(Labels.tryAgain) { Task { await model.tryAgain() } }.padding(.top, Look.space3)
      }
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(.vertical, Look.space12)
  }
}
