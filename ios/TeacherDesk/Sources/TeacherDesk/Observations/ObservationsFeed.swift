import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Everything noticed in the class, the newest first, under the day it was observed (web/Observations.tsx).
struct ObservationsFeed: View {
  let model: ObservationsModel
  /// The first of the cards Show More brought. No other takes the keyboard, so Tab doesn't stop at every one.
  @State private var first: String?
  /// The card with the keyboard.
  @FocusState private var at: String?
  /// Show More has asked for more: how many cards there were.
  @State private var before: Int?

  private static let width: CGFloat = 860

  var body: some View {
    VStack(spacing: 0) {
      TopEdge()
      OfflineLine()
      ScrollViewReader { place in
        ScrollView {
          // Not lazy: VoiceOver's list of headings has only the ones that are made.
          VStack(alignment: .leading, spacing: Look.space6) {
            VStack(alignment: .leading, spacing: Look.space3) {
              // What its shorthand offers lies over the bar.
              box.zIndex(1)
              FindBar(model: model)
            }
            .zIndex(1)
            .background {
              // The page switcher shows the page's name. VoiceOver has it at the top of its headings too, as on the web.
              Color.clear.accessibilityElement().accessibilityLabel(Labels.observations)
                .accessibilityAddTraits(.isHeader).accessibilityHeading(.h1).accessibilitySortPriority(1)
            }
            if let feed = model.shown?.feed { notes(feed) } else { ProgressView().frame(maxWidth: .infinity) }
          }
          .frame(maxWidth: Self.width)
          .padding([.horizontal, .top], Look.space3)
          .padding(.bottom, Look.space8)
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .onChange(of: model.revealed) {
          if let key = model.revealed { place.scrollTo(key, anchor: .center) }
        }
      }
    }
    .foregroundStyle(Look.text)
    .background(Look.bg)
    .reads(model.asked) { try await model.readSoon() }
    .task { await model.openNote() }
    .onChange(of: model.desk.noteAsked, initial: true) { model.answer() }
    .onChange(of: model.desk.noteTurns) { model.note?.takeKeyboard() }
    .onChange(of: model.note?.flagged) { Task { await model.tellFlagged() } }
    .noteWindows(model.acts)
    .overlay(alignment: .bottom) {
      if let words = model.flagged?.words {
        UndoMessage(words: words) { model.unflag() }
          .task(id: words) {
            try? await Task.sleep(for: .seconds(10))
            if !Task.isCancelled { model.forgetFlagged() }
          }
      }
    }
    .onChange(of: model.limit) { was, now in
      before = (now ?? 0) > (was ?? 0) ? model.cards.count : nil
      // A search or a filter starts again at the newest, and Show More may bring the same card first.
      if now == nil { first = nil }
    }
    .onChange(of: model.shown) {
      // The keyboard goes to the first of the new ones, on the answer to that press and no later one.
      if let before, model.cards.count > before { first = model.cards[before].key }
      before = nil
    }
    .onChange(of: first) { at = first }
    .spoken(model.noMatch)
  }

  /// Where the next note is written.
  @ViewBuilder private var box: some View {
    VStack {
      if let note = model.note { NoteStrip(note: note) } else { ProgressView().frame(maxWidth: .infinity) }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface)
        .shadow(color: .black.opacity(0.08), radius: 1.5, y: 1)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.addObservation)
  }

  private var by: CardFilters {
    CardFilters(
      type: { card, type in model.press(card) { model.filter(type: type) } },
      tag: { card, tag in model.press(card) { model.filter(tag: tag) } })
  }

  @ViewBuilder private func notes(_ feed: Rules.Feed) -> some View {
    if let empty = feed.empty {
      NothingToShow(
        title: empty.title, hint: empty.hint, tryAgain: empty.canTryAgain ? { Task { await model.tryAgain() } } : nil)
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
          ObservationCard(
            card: card, acts: model.acts, by: by, isFaded: model.isPreviewing && !card.isOpenConcern,
            isRevealed: card.key == model.revealed, hasKeyboard: at == card.key
          )
          .focusable(card.key == first)
          .focused($at, equals: card.key)
          .onKeyPress(keys: [.return, .space]) { _ in
            guard at == card.key else { return .ignored }
            model.acts.edit(card)
            return .handled
          }
          .id(card.key)
        }
      }
    }
    if !feed.more.isEmpty {
      HStack(spacing: Look.space3) {
        Text(feed.more).font(.system(size: Look.textSm)).foregroundStyle(Look.text3)
        Button(Labels.showMore) {
          model.showMore()
        }
      }
      .frame(maxWidth: .infinity)
    }
  }
}
