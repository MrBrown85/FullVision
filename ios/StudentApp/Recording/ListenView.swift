import FullVisionKit
import StudentAPI
import SwiftUI

/// Listen to Your Work (s/rec-feedback-play.ts): the whole recording with the teacher's comments at their moments. A
/// comment, or a criterion's moment, plays from there; the comment being heard is lit.
struct ListenView: View {
  let recording: Recording
  @State private var player = WholePlayer()
  @State private var feedback: RecFeedback?
  @State private var failed = false

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(recording.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text(line).font(.subheadline).foregroundStyle(Color.ink2)
      }
      if failed {
        DidNotLoad(title: "Your Recording Didn’t Load") { await load() }
      } else if let feedback {
        controls(feedback)
        if !feedback.criteria.isEmpty { criteria(feedback) }
        if !feedback.comments.isEmpty { comments(feedback) }
      } else {
        ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
      }
    }
    .navigationTitle("Listen to Your Work")
    .navigationBarTitleDisplayMode(.inline)
    .task { await load() }
    .onDisappear { player.stop() }
  }

  /// "3 Parts · 7:17 · 2 Comments"
  private var line: String {
    let parts = recording.parts.count == 1 ? "1 Part" : "\(recording.parts.count) Parts"
    return [parts, Recording.clock(recording.totalMs), feedback.map { RecFeedback.count($0.comments.count) } ?? ""]
      .filter { !$0.isEmpty }.joined(separator: " · ")
  }

  private func load() async {
    failed = false
    if recording.rec == nil { await recording.read() }
    guard let got = await recording.readFeedback() else {
      failed = true
      return
    }
    player.load(recording.parts, links: await recording.links())
    feedback = got
  }

  private func controls(_ feedback: RecFeedback) -> some View {
    Card {
      HStack(spacing: 16) {
        Button(action: player.toggle) {
          Image(systemName: player.playing ? "pause.circle.fill" : "play.circle.fill").font(.system(size: 52))
        }
        .buttonStyle(.plain).foregroundStyle(Color.action)
        .accessibilityLabel(player.playing ? "Pause" : "Play")
        VStack(alignment: .leading, spacing: 6) {
          Timeline(at: player.at, total: player.total, moments: feedback.comments.map { Int($0.at) }) {
            player.play(from: $0)
          }
          .frame(height: 28)
          Text(Recording.clock(player.at) + " / " + Recording.clock(player.total))
            .font(.subheadline.monospacedDigit()).foregroundStyle(Color.ink2)
        }
      }
    }
  }

  private func criteria(_ feedback: RecFeedback) -> some View {
    Card {
      CardTitle("Where Your Teacher Heard It")
      ForEach(feedback.criteria, id: \.id) { criterion in
        HStack {
          Text(criterion.name ?? "").fontWeight(.semibold)
          Spacer()
          if let at = feedback.moment(criterion.id) {
            Button(Recording.clock(at), systemImage: "play.fill") { player.play(from: at) }
              .buttonStyle(.bordered).buttonBorderShape(.roundedRectangle(radius: 8)).font(
                .subheadline.monospacedDigit()
              )
              .accessibilityLabel("Hear " + (criterion.name ?? "") + " at " + Recording.clock(at))
          }
        }
        .padding(.vertical, 6)
      }
    }
  }

  private func comments(_ feedback: RecFeedback) -> some View {
    let lit = player.playing || player.at > 0 ? feedback.active(at: player.at)?.id : nil
    return VStack(alignment: .leading, spacing: 12) {
      Text("Comments").font(.title2.bold()).accessibilityAddTraits(.isHeader)
      ForEach(feedback.comments, id: \.id) { comment in
        Button {
          player.play(from: Int(comment.at))
        } label: {
          VStack(alignment: .leading, spacing: 6) {
            HStack {
              Label(Recording.clock(Int(comment.at)), systemImage: "play.fill").font(.subheadline.monospacedDigit())
                .foregroundStyle(Color.action)
              Text(feedback.name(comment.crit)).font(.subheadline).foregroundStyle(Color.ink2)
              Spacer()
              if lit == comment.id {
                Text("Playing").font(.subheadline.weight(.semibold)).foregroundStyle(Color.action)
              }
            }
            Text(comment.text ?? "").foregroundStyle(Color.ink).multilineTextAlignment(.leading)
          }
          .padding(16)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(lit == comment.id ? Color.said : .white, in: .rect(cornerRadius: 16))
        }
        .buttonStyle(.plain)
      }
    }
  }
}

/// The whole recording as a bar: what has played filled, a tick at each comment; a tap plays from there.
private struct Timeline: View {
  let at: Int, total: Int, moments: [Int]
  let seek: (Int) -> Void

  var body: some View {
    GeometryReader { box in
      let width = box.size.width
      let share = total > 0 ? CGFloat(at) / CGFloat(total) : 0
      ZStack(alignment: .leading) {
        Capsule().fill(Color.hairline).frame(height: 6)
        Capsule().fill(Color.action).frame(width: width * min(1, share), height: 6)
        ForEach(moments, id: \.self) { moment in
          Rectangle().fill(Color.revise).frame(width: 3, height: 18)
            .offset(x: total > 0 ? width * CGFloat(moment) / CGFloat(total) - 1.5 : 0)
        }
      }
      .frame(maxHeight: .infinity)
      .contentShape(.rect)
      .onTapGesture { point in seek(total > 0 ? Int(CGFloat(total) * point.x / width) : 0) }
    }
    .accessibilityElement()
    .accessibilityLabel("Played \(Recording.clock(at)) of \(Recording.clock(total))")
    .accessibilityAdjustableAction { direction in
      seek(direction == .increment ? at + 10_000 : max(0, at - 10_000))
    }
  }
}
