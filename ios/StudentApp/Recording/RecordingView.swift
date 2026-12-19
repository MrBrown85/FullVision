import StudentAPI
import SwiftUI
import UIKit

/// Your Recording (s/rec.ts): the parts in order, each played, renamed, trimmed or thrown away, with Record Another
/// Part, Send Recording and Paste a Link Instead. Once sent, what went and Unsend while the teacher has not started.
struct RecordingView: View {
  let recording: Recording
  @State private var recordingNow = false
  @State private var pasting = false
  @State private var renaming: RecPart?
  @State private var newName = ""
  @State private var trimming: RecPart?
  @State private var askingToUnsend = false

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(recording.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text(standing).font(.subheadline).foregroundStyle(Color.ink2)
      }
      if recording.rec == nil, !recording.message.isEmpty {
        DidNotLoad(title: "Your Recording Didn’t Load") { await recording.read() }
      } else if recording.rec == nil {
        ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
      } else {
        let link = recording.isSent ? recording.rec?.link : nil
        if recording.takesRecording, link == nil, !recording.parts.isEmpty || !recording.uploads.isEmpty { parts }
        if let link { sentLink(link) }
        if recording.canChange, recording.parts.isEmpty, recording.uploads.isEmpty { aim }
        buttons
      }
    }
    .navigationTitle("Your Recording")
    .navigationBarTitleDisplayMode(.inline)
    .task { await recording.read() }
    .onDisappear { recording.player.stop() }
    .sheet(isPresented: $recordingNow) { RecorderSheet(recording: recording) }
    .sheet(isPresented: $pasting) { LinkSheet(recording: recording) }
    .sheet(item: $trimming) { TrimSheet(recording: recording, part: $0) }
    .alert("Rename Part", isPresented: .init(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
      TextField("Name", text: $newName)
      Button("Save") { if let part = renaming { Task { await recording.rename(part, newName) } } }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("Up to 30 characters.")
    }
    .alert("Unsend Your Recording?", isPresented: $askingToUnsend) {
      Button("Unsend", role: .destructive) { Task { await recording.unsend() } }
      Button("Keep It Sent", role: .cancel) {}
    } message: {
      Text("It comes back here so you can change it. Send it again when it’s ready.")
    }
  }

  /// "Saved · Not Sent Yet", "Sent to Your Teacher · Dec 4, 12:11 PM".
  private var standing: String {
    let when = Day.moment(recording.rec?.sent_at).map(Day.withTime) ?? ""
    switch recording.status {
    case "sent": return ["Sent to Your Teacher", when].filter { !$0.isEmpty }.joined(separator: " · ")
    case "returned": return "Returned"
    case "draft": return "Saved · Not Sent Yet"
    default: return recording.isOpen ? "Nothing Recorded Yet" : "This one is closed"
    }
  }

  private var parts: some View {
    Card {
      HStack(alignment: .firstTextBaseline) {
        CardTitle(recording.parts.count == 1 ? "1 Part" : "\(recording.parts.count) Parts")
        Spacer()
        Text(length).font(.subheadline.monospacedDigit()).foregroundStyle(Color.ink2)
      }
      VStack(spacing: 0) {
        ForEach(recording.parts, id: \.id) { part in
          PartRow(recording: recording, part: part, rename: { startRename(part) }, trim: { trimming = part })
          if part.id != recording.parts.last?.id || !recording.uploads.isEmpty { Divider() }
        }
        ForEach(recording.uploads) { UploadRow(recording: recording, upload: $0) }
      }
    }
  }

  /// What the teacher asked for, before anything is recorded.
  private var aim: some View {
    let target = recording.rec?.target_ms ?? 0
    let minutes = Int((Double(target) / 60_000).rounded())
    let length = target > 0 ? "Aim for about \(minutes) \(minutes == 1 ? "minute" : "minutes"). " : ""
    return Text(
      length + (recording.takesRecording ? "Record it in parts if you like: each part is saved as you go." : ""))
  }

  /// "4:05 of about 8:00"
  private var length: String {
    let total = Recording.clock(recording.totalMs)
    guard let target = recording.rec?.target_ms, target > 0 else { return total }
    return total + " of about " + Recording.clock(target)
  }

  private func startRename(_ part: RecPart) {
    newName = part.name ?? ""
    renaming = part
  }

  private func sentLink(_ link: RecSentLink) -> some View {
    Card {
      CardTitle("Your Link")
      if let url = URL(string: link.url) {
        Link(destination: url) {
          Label(link.url, systemImage: "link").lineLimit(2).multilineTextAlignment(.leading)
        }
      } else {
        Text(link.url)
      }
    }
  }

  @ViewBuilder private var buttons: some View {
    VStack(spacing: 12) {
      if recording.canChange {
        if recording.takesRecording {
          let first = recording.parts.isEmpty && recording.uploads.isEmpty
          BigButton(first ? "Start Recording" : "Record Another Part", systemImage: "mic.fill", prominent: first) {
            recording.player.stop()
            recordingNow = true
          }
        }
        if !recording.parts.isEmpty {
          BigButton("Send Recording", systemImage: "paperplane.fill", prominent: true, busy: recording.busy) {
            Task { await recording.send() }
          }
        }
        if recording.takesLink {
          BigButton(recording.takesRecording ? "Paste a Link Instead" : "Paste a Link", systemImage: "link") {
            pasting = true
          }
        }
      } else if recording.status == "sent", recording.rec?.can_unsend == true {
        BigButton("Unsend", systemImage: "arrow.uturn.backward", busy: recording.busy) { askingToUnsend = true }
      } else if !recording.isOpen, !recording.isSent {
        Locked(words: "This one is closed")
      }
      if !recording.message.isEmpty { Message(text: recording.message) }
    }
  }
}
