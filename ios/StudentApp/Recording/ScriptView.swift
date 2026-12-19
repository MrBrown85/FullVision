import FullVisionKit
import StudentAPI
import SwiftUI

extension Recording {
  /// The student's own Write It Here writing for this piece, read from while recording; nil when there is none.
  func script() async -> String? {
    guard let me = session.signedIn, let reply = try? await session.server.writing(piece, me) else { return nil }
    let words = (reply.draft?.writing ?? reply.sent.first.map { WritingBody($0.body) })?.words ?? ""
    return words.isEmpty ? nil : words
  }

  /// The piece's writing, to write or change the script in. Saved as a draft; sent only if the piece takes writing.
  func scriptDraft() -> Writing? {
    guard let me = session.signedIn else { return nil }
    return Writing(server: session.server, me: me, piece: piece, revising: false)
  }
}

/// Show My Script as a teleprompter (s/rec-script.ts; Colin, Dec 19: "it should function as a teleprompter"): the
/// student's writing in large type on black, moving up by itself while the recording runs and stopping when it
/// pauses. The line to read sits at the arrows. A finger drags it back or ahead; Slower and Faster, and the text size,
/// change while it runs, and are kept for next time.
struct Teleprompter: View {
  let words: String
  let running: Bool
  @AppStorage("prompterSize") private var size = 34.0
  @AppStorage("prompterSpeed") private var speed = 30.0
  /// Where the words were moved to when they last stopped or changed speed, and since when they have moved.
  @State private var base: CGFloat = 0
  @State private var since: Date?
  @State private var dragged: CGFloat = 0
  @State private var tall: CGFloat = 0

  var body: some View {
    VStack(spacing: 10) {
      GeometryReader { box in
        let line = box.size.height * 0.3
        TimelineView(.animation(paused: since == nil)) { time in
          Text(words)
            .font(.system(size: size, weight: .semibold))
            .lineSpacing(size * 0.35)
            .foregroundStyle(.white)
            .frame(width: box.size.width - 48, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) {
              $0.size.height
            } action: {
              tall = $0
            }
            .offset(x: 24, y: line - size * 0.6 - moved(at: time.date))
        }
        .frame(width: box.size.width, height: box.size.height, alignment: .topLeading)
        .clipped()
        .mask(
          LinearGradient(
            stops: [
              .init(color: .clear, location: 0), .init(color: .black, location: 0.18),
              .init(color: .black, location: 0.8), .init(color: .clear, location: 1),
            ],
            startPoint: .top, endPoint: .bottom)
        )
        .overlay(alignment: .topLeading) { marks(width: box.size.width).offset(y: line - 8) }
        .contentShape(.rect)
        .gesture(drag)
      }
      .background(.black, in: .rect(cornerRadius: 12))
      .accessibilityElement()
      .accessibilityLabel("Your Script")
      .accessibilityValue(words)
      controls
    }
    .onChange(of: running, initial: true) { restart(moving: running) }
    .onChange(of: speed) { restart(moving: since != nil) }
  }

  /// How far the words have moved up.
  private func moved(at now: Date) -> CGFloat {
    let going = since.map { CGFloat(now.timeIntervalSince($0)) * speed * CGFloat(size / 34) } ?? 0
    return min(max(0, base + going - dragged), max(0, tall))
  }

  /// Holds where the words are, and starts them again from there or stops them.
  private func restart(moving: Bool) {
    base = moved(at: .now)
    since = moving ? .now : nil
  }

  private var drag: some Gesture {
    DragGesture()
      .onChanged { value in
        if since != nil { restart(moving: false) }
        dragged = value.translation.height
      }
      .onEnded { _ in
        base = moved(at: .now)
        dragged = 0
        since = running ? .now : nil
      }
  }

  /// The arrows at each side that mark the line to read.
  private func marks(width: CGFloat) -> some View {
    HStack {
      Image(systemName: "arrowtriangle.right.fill")
      Spacer()
      Image(systemName: "arrowtriangle.left.fill")
    }
    .font(.system(size: 16))
    .foregroundStyle(Color.yellow)
    .padding(.horizontal, 4)
    .frame(width: width)
    .accessibilityHidden(true)
  }

  private var controls: some View {
    HStack(spacing: 12) {
      Button("Back to the Top", systemImage: "arrow.up.to.line") {
        base = 0
        since = running ? .now : nil
      }
      Button("Smaller", systemImage: "textformat.size.smaller") { size = max(24, size - 4) }.disabled(size <= 24)
      Button("Larger", systemImage: "textformat.size.larger") { size = min(56, size + 4) }.disabled(size >= 56)
      Slider(value: $speed, in: 10...80) {
        Text("Speed")
      } minimumValueLabel: {
        Image(systemName: "tortoise.fill").accessibilityLabel("Slower")
      } maximumValueLabel: {
        Image(systemName: "hare.fill").accessibilityLabel("Faster")
      }
    }
    .labelStyle(.iconOnly)
    .buttonStyle(.bordered)
  }
}

/// No script yet: what the teleprompter is for, and Write My Script.
struct NoScript: View {
  let write: () -> Void

  var body: some View {
    VStack(spacing: 16) {
      Image(systemName: "text.alignleft").font(.largeTitle).foregroundStyle(Color.ink2)
      Text("Write what you’ll say, and it scrolls up here by itself while you record.")
        .multilineTextAlignment(.center)
        .foregroundStyle(Color.ink2)
      BigButton("Write My Script", systemImage: "square.and.pencil", prominent: true, action: write)
    }
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color(uiColor: .secondarySystemBackground), in: .rect(cornerRadius: 12))
  }
}

/// 3, 2, 1 over the teleprompter before the recording starts.
struct Counting: View {
  let number: Int

  var body: some View {
    Text("\(number)")
      .font(.system(size: 120, weight: .bold).monospacedDigit())
      .foregroundStyle(.white)
      .contentTransition(.numericText(countsDown: true))
      .animation(.default, value: number)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(.black.opacity(0.6), in: .rect(cornerRadius: 12))
      .accessibilityLabel("Starting in \(number)")
  }
}

extension Writing: Identifiable {}
