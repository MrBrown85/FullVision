import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

/// Hand In, in Control Center, on the Lock Screen and on the Action Button: the scanner on the next piece due.
struct HandInControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "ca.fullvision.student.handin") {
      ControlWidgetButton(action: HandInNow()) { Label("Hand In", systemImage: "doc.viewfinder") }
    }
    .displayName("Hand In")
    .description("Open Check and Hand In on your next piece due.")
  }
}

struct HandInNow: AppIntent {
  static let title: LocalizedStringResource = "Hand In"
  static let description = IntentDescription("Open Check and Hand In on your next piece due.")

  func perform() async throws -> some IntentResult & OpensIntent {
    let next = Glance.sorted(Glance.all().flatMap(\.items)).first { $0.takes == true }
    let link = next.map { Glance.link($0.id, $0.enrollment, "handin") } ?? Glance.link(nil, nil, "assignments")
    return .result(opensIntent: OpenURLIntent(link))
  }
}

/// Work going up: how many pages, then Handed In.
struct SendingActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: SendingAttributes.self) { context in
      HStack(spacing: 12) {
        SendingMark(state: context.state).font(.title)
        VStack(alignment: .leading, spacing: 2) {
          Text(Self.words(context.state)).font(.headline)
          Text(context.attributes.title).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
          if !context.state.done, context.state.pages > 0 {
            ProgressView(value: Double(context.state.up), total: Double(max(1, context.state.pages))).tint(Ink.blue)
          }
        }
      }
      .padding()
      .activityBackgroundTint(Color(uiColor: .systemBackground))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { SendingMark(state: context.state).font(.title2) }
        DynamicIslandExpandedRegion(.center) {
          VStack(spacing: 2) {
            Text(Self.words(context.state)).font(.headline)
            Text(context.attributes.title).font(.caption).foregroundStyle(.secondary).lineLimit(1)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          if !context.state.done, context.state.pages > 0 {
            ProgressView(value: Double(context.state.up), total: Double(max(1, context.state.pages))).tint(Ink.blue)
          }
        }
      } compactLeading: {
        SendingMark(state: context.state)
      } compactTrailing: {
        Text(context.state.done ? "Sent" : "\(context.state.up)/\(context.state.pages)").monospacedDigit()
      } minimal: {
        SendingMark(state: context.state)
      }
    }
  }

  static func words(_ state: SendingAttributes.ContentState) -> String {
    if state.done { return "Handed In" }
    if state.waiting { return "Waiting for a Connection" }
    if state.pages == 0 { return "Sending" }
    return "Sending \(state.pages) \(state.pages == 1 ? "Page" : "Pages")"
  }
}

private struct SendingMark: View {
  let state: SendingAttributes.ContentState
  var body: some View {
    Image(systemName: state.done ? "checkmark.circle.fill" : state.waiting ? "wifi.slash" : "arrow.up.circle.fill")
      .foregroundStyle(state.done ? Ink.green : Ink.blue)
  }
}

/// A part being recorded: the clock, and the teacher's aim.
struct RecordingActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RecordingAttributes.self) { context in
      HStack(spacing: 12) {
        Image(systemName: context.state.from == nil ? "pause.circle.fill" : "record.circle").font(.title)
          .foregroundStyle(Ink.red)
        VStack(alignment: .leading, spacing: 2) {
          Text(context.state.from == nil ? "Paused" : "Recording").font(.headline)
          Text(context.attributes.title).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 2) {
          RecordingClock(state: context.state).font(.title2.monospacedDigit().weight(.semibold))
          if context.attributes.aim > 0 {
            Text("of about \(Self.clock(context.attributes.aim))").font(.caption).foregroundStyle(.secondary)
          }
        }
      }
      .padding()
      .activityBackgroundTint(Color(uiColor: .systemBackground))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Image(systemName: context.state.from == nil ? "pause.circle.fill" : "record.circle").font(.title2)
            .foregroundStyle(Ink.red)
        }
        DynamicIslandExpandedRegion(.center) {
          Text(context.attributes.title).font(.headline).lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          RecordingClock(state: context.state).font(.title3.monospacedDigit())
        }
        DynamicIslandExpandedRegion(.bottom) {
          if context.attributes.aim > 0 {
            Text("Aim for about \(Self.clock(context.attributes.aim))").font(.caption).foregroundStyle(.secondary)
          }
        }
      } compactLeading: {
        Image(systemName: "record.circle").foregroundStyle(Ink.red)
      } compactTrailing: {
        RecordingClock(state: context.state).monospacedDigit().frame(maxWidth: 52)
      } minimal: {
        Image(systemName: "record.circle").foregroundStyle(Ink.red)
      }
    }
  }

  static func clock(_ seconds: TimeInterval) -> String {
    let all = Int(seconds.rounded())
    return "\(all / 60):" + String(format: "%02d", all % 60)
  }
}

/// Running from when the clock read 0, or still while paused.
private struct RecordingClock: View {
  let state: RecordingAttributes.ContentState
  var body: some View {
    if let from = state.from {
      Text(timerInterval: from...Date.distantFuture, countsDown: false)
    } else {
      Text(RecordingActivity.clock(state.seconds))
    }
  }
}
