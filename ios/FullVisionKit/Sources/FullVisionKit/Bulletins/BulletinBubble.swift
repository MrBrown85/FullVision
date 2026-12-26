import SwiftUI

/// A file in a bulletin: a photo, or a PDF whose pages swipe.
public struct BulletinAttachment: Equatable, Sendable {
  public let id: String
  public let isPhoto: Bool
  public let title: String
  /// 1 to 20.
  public let pageCount: Int

  public init(id: String, isPhoto: Bool, title: String, pageCount: Int) {
    (self.id, self.isPhoto, self.title, self.pageCount) = (id, isPhoto, title, pageCount)
  }
}

/// A link in a bulletin, by the site's name.
public struct BulletinLink: Equatable, Sendable {
  public let title: String
  public let url: URL

  /// Nil for anything that is not a web address: then there is no card that could open it.
  public init?(title: String, address: String?) {
    guard let url = address.flatMap(URL.init(string:)), ["http", "https"].contains(url.scheme?.lowercased()),
      url.host()?.isEmpty == false
    else { return nil }
    (self.title, self.url) = (title, url)
  }
}

/// One bulletin as its bubble draws it: the words and what is in them, with its time already worded.
public struct BulletinContent: Equatable, Sendable {
  public let isReminder: Bool
  public let words: String
  /// A reminder's last day pinned, as it reads: "Tue, Dec 1".
  public let until: String?
  public let link: BulletinLink?
  public let files: [BulletinAttachment]
  /// "2:15 PM", and " · Edited" when it was.
  public let time: String

  public init(
    isReminder: Bool, words: String, until: String? = nil, link: BulletinLink? = nil, files: [BulletinAttachment] = [],
    time: String
  ) {
    (self.isReminder, self.words, self.until, self.link, self.files, self.time) = (
      isReminder, words, until, link, files, time
    )
  }
}

/// One bulletin as a message, as Messages draws one: its words, link, photos and PDF pages. `mine` is the teacher's
/// own, blue on the right; students see it grey on the left. The time is not in the bubble: pulling the feed left shows
/// it (`bulletinTime`), and VoiceOver reads it. The piece a reminder is about goes in the slot, so the students' feed
/// and the teacher's list draw the same bubble. `holdsActions`: the slot holds something to press, so the bubble takes
/// the width. `tapbacks`: a reader may react, as in Messages: hold the bubble down, or tap it twice, for the six; the
/// one chosen sits on its corner.
public struct BulletinBubble<Linked: View>: View {
  let bulletin: BulletinContent
  let pages: SharedPages
  let mine: Bool
  let holdsActions: Bool
  let tapbacks: Tapbacks?
  let held: (() -> AnyView)?
  let linked: Linked
  @State private var lifted: Lift?
  @State private var place = Place()
  @GestureState private var isHeld = false
  @State private var isPartHeld = false
  /// The page each file is swiped to, on the feed and lifted off it.
  @State private var pageAt: [String: Int] = [:]
  @Environment(\.accessibilityReduceMotion) private var still

  public init(
    _ bulletin: BulletinContent, pages: SharedPages, mine: Bool = false, holdsActions: Bool = false,
    tapbacks: Tapbacks? = nil, held: (() -> AnyView)? = nil, @ViewBuilder linked: () -> Linked
  ) {
    (self.bulletin, self.pages, self.mine, self.holdsActions) = (bulletin, pages, mine, holdsActions)
    (self.tapbacks, self.held, self.linked) = (tapbacks, held, linked())
  }

  public var body: some View {
    HStack(spacing: 0) {
      if mine { Spacer(minLength: isWide ? 32 : 56) }
      bubble()
        // Its place in the feed is empty while it is lifted off it.
        .opacity(lifted == nil ? 1 : 0)
        .scaleEffect(isPressed && !still ? 0.96 : 1)
        .animation(.easeOut(duration: 0.2).delay(isPressed ? 0.12 : 0), value: isPressed)
        .contentShape(MessageShape(mine: mine))
        .modifier(HeldMenu(mine: mine, menu: held))
        .onGeometryChange(for: CGRect.self) {
          $0.frame(in: .global)
        } action: {
          place.now = $0
        }
        .padding(.top, tapbacks?.chosen == nil ? 0 : 14)
        .environment(
          \.bulletinHold,
          lifts
            ? BulletinHold {
              lift(held: true)
            } isHeld: {
              isPartHeld = $0
            } : nil
        )
        // A press that lifts it does not also open the photo or link under the finger.
        .allowsHitTesting(lifted == nil)
        .simultaneousGesture(TapGesture(count: 2).onEnded { lift(held: false) }, isEnabled: lifts)
        .simultaneousGesture(
          LongPressGesture(minimumDuration: 0.35).updating($isHeld) { now, pressed, _ in pressed = now }
            .onEnded { _ in lift(held: true) },
          isEnabled: lifts
        )
        .fullScreenCover(item: $lifted) { from in
          LiftedBulletin(from: from.place, isPressed: from.isPressed, tapbacks: tapbacks, words: words) {
            bubble(hasBadge: $0)
          } done: {
            withTransaction(\.disablesAnimations, true) { lifted = nil }
          }
          .presentationBackground(.clear)
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: lifted != nil) { _, on in on }
        .sensoryFeedback(.impact(weight: .light), trigger: tapbacks?.chosen)
        .animation(.snappy(duration: 0.25), value: tapbacks?.chosen)
        .frame(maxWidth: 520, alignment: mine ? .trailing : .leading)
        .accessibilityElement(children: .contain)
        .accessibilityValue(
          [bulletin.time, tapbacks?.chosen.map { "You reacted " + $0.name }].compactMap(\.self).joined(separator: ", ")
        )
        .accessibilityActions {
          if let tapbacks {
            ForEach(Tapback.allCases) { tapback in
              Button(tapbacks.chosen == tapback ? "Take Back " + tapback.name : "React " + tapback.name) {
                tapbacks.pick(tapback)
              }
            }
          }
        }
      if !mine { Spacer(minLength: isWide ? 32 : 56) }
    }
  }

  private func bubble(hasBadge: Bool = true) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      kind
      if let words { Text(verbatim: words) }
      linked
      if let link = bulletin.link { WebsiteCard(link: link) }
      ForEach(bulletin.files, id: \.id) { file in
        BulletinFileView(
          file: file, pages: pages, mine: mine,
          at: Binding {
            pageAt[file.id] ?? 0
          } set: {
            pageAt[file.id] = $0
          })
      }
    }
    .foregroundStyle(mine ? .white : Color.ink)
    .padding(.vertical, 8)
    .padding(.leading, mine ? 12 : 17)
    .padding(.trailing, mine ? 17 : 12)
    .background(fill, in: MessageShape(mine: mine))
    .overlay(alignment: mine ? .topLeading : .topTrailing) {
      if hasBadge, let chosen = tapbacks?.chosen {
        TapbackBadge(tapback: chosen).offset(x: mine ? -12 : 12, y: -14).transition(.scale.combined(with: .opacity))
      }
    }
  }

  private var words: String? {
    bulletin.words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : bulletin.words
  }

  /// One got from someone else is lifted for its reactions, or to copy it. The teacher's own has a menu.
  private var lifts: Bool { !mine && held == nil && (tapbacks != nil || words != nil) }

  private var isPressed: Bool { isHeld || isPartHeld }

  private func lift(held: Bool) {
    guard lifted == nil else { return }
    withTransaction(\.disablesAnimations, true) { lifted = Lift(place: place.now, isPressed: held && !still) }
  }

  private struct Lift: Identifiable {
    let place: CGRect
    let isPressed: Bool
    var id: CGFloat { place.minY }
  }

  /// Where the bubble is, without drawing it again each time the feed is scrolled.
  private final class Place { var now = CGRect.zero }

  /// Messages' blue for the teacher's own; a student's reminder keeps its yellow.
  private var fill: Color {
    if mine { return Color(hex: 0x0A7AFF) }
    return bulletin.isReminder ? Color(hex: 0xFFF1C2) : Color(hex: 0xE9E9EB)
  }

  /// One with something to press takes the width.
  private var isWide: Bool { !bulletin.files.isEmpty || bulletin.link != nil || holdsActions }

  @ViewBuilder private var kind: some View {
    if bulletin.isReminder {
      Label("Reminder" + (bulletin.until.map { " · Until " + $0 } ?? ""), systemImage: "pin.fill")
        .font(.footnote.weight(.semibold)).foregroundStyle(mine ? .white : Color(hex: 0x8A4B00))
    } else if bulletin.link == nil, bulletin.files.count == 1, bulletin.files[0].isPhoto {
      Text("Photo").font(.footnote.weight(.semibold))
    }
  }
}

extension BulletinBubble where Linked == EmptyView {
  /// A bubble with nothing in its slot.
  public init(
    _ bulletin: BulletinContent, pages: SharedPages, mine: Bool = false, tapbacks: Tapbacks? = nil,
    held: (() -> AnyView)? = nil
  ) {
    self.init(bulletin, pages: pages, mine: mine, tapbacks: tapbacks, held: held, linked: { EmptyView() })
  }
}

/// A link, by the site's name. It asks before it opens the website.
private struct WebsiteCard: View {
  let link: BulletinLink
  @Environment(\.openURL) private var openURL
  @State private var asking = false

  var body: some View {
    Button {
      asking = true
    } label: {
      HStack(spacing: 10) {
        VStack(alignment: .leading, spacing: 2) {
          Text(link.title.isEmpty ? site : link.title).fontWeight(.semibold)
          Text(site).font(.footnote).foregroundStyle(Color.ink2)
        }
        .multilineTextAlignment(.leading)
        .foregroundStyle(Color.ink)
        Spacer(minLength: 0)
        Image(systemName: "safari").font(.title3).foregroundStyle(Color.action).accessibilityHidden(true)
      }
      .padding(12)
      .background(.white, in: .rect(cornerRadius: 12))
      .contentShape(.rect)
    }
    .buttonStyle(.liftsWhenHeld)
    .accessibilityHint("Opens a website")
    .alert("Open This Website?", isPresented: $asking) {
      Button("Cancel", role: .cancel) {}
      Button("Open Website") { openURL(link.url) }.keyboardShortcut(.defaultAction)
    } message: {
      Text(verbatim: String(link.url.absoluteString.prefix(300)))
    }
  }

  private var site: String { (link.url.host() ?? "").replacing(/^www\./.ignoresCase(), with: "") }
}

/// A photo, or a PDF's pages to swipe through. A tap opens it full size.
private struct BulletinFileView: View {
  let file: BulletinAttachment
  let pages: SharedPages
  let mine: Bool
  @Binding var at: Int
  @State private var open = false
  /// Within a screen or so of being seen: a feed's older photos are not fetched until the teacher or student nears them.
  @State private var near = false

  init(file: BulletinAttachment, pages: SharedPages, mine: Bool, at: Binding<Int>) {
    (self.file, self.pages, self.mine, _at) = (file, pages, mine, at)
    _near = State(initialValue: pages.ready(file.id, at.wrappedValue) != nil)
  }

  private var count: Int { min(max(1, file.pageCount), 20) }
  private var title: String { file.title.isEmpty ? (file.isPhoto ? "Photo" : "File") : file.title }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Group { if near { photo } else { Color.clear } }
        .frame(height: 220)
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: Bool.self) { place in
          guard let seen = place.bounds(of: .scrollView(axis: .vertical)) else { return true }
          return seen.insetBy(dx: 0, dy: -600).intersects(CGRect(origin: .zero, size: place.size))
        } action: {
          if $0 { near = true }
        }
        .background(Color(hex: 0xECEEF2))
        .clipShape(.rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
      if count > 1 || title != "Photo" {
        Text(title + (count > 1 ? " · Page \(at + 1) of \(count)" : "")).font(.footnote)
          .foregroundStyle(mine ? Color.white.opacity(0.85) : Color.ink2)
          .accessibilityHidden(true)
      }
    }
    .sheet(isPresented: $open) { PagesReader(title: title, at: at) { await pages.pdf(file.id) } }
  }

  private var photo: some View {
    TabView(selection: $at) {
      ForEach(0..<count, id: \.self) { n in
        Button {
          open = true
        } label: {
          SharedPage(file: file.id, at: n, open: open, pages: pages)
        }
        .buttonStyle(.liftsWhenHeld)
        .accessibilityLabel(count == 1 ? title : "\(title), page \(n + 1) of \(count)")
        .accessibilityHint("Opens it full size")
        .tag(n)
      }
    }
    .tabViewStyle(.page(indexDisplayMode: .never))
  }
}

/// One page's picture, fetched as it comes near. One that did not come is asked for again when it is opened or closed.
private struct SharedPage: View {
  let file: String
  let at: Int
  let open: Bool
  let pages: SharedPages
  @State private var image: UIImage?

  var body: some View {
    Group {
      if let image = image ?? pages.ready(file, at) {
        Image(uiImage: image).resizable().scaledToFit()
      } else {
        ProgressView()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .contentShape(.rect)
    .task(id: open) { if image == nil { image = await pages.preview(file, at) } }
  }
}

/// The teacher's own bulletin held down lifts off the feed in its own shape, with its menu.
private struct HeldMenu: ViewModifier {
  let mine: Bool
  let menu: (() -> AnyView)?

  func body(content: Content) -> some View {
    if let menu {
      content.contentShape(.contextMenuPreview, MessageShape(mine: mine)).contextMenu { menu() }
    } else {
      content
    }
  }
}
