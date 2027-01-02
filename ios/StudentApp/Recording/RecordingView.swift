import FullVisionKit
import StudentAPI
import SwiftUI
import UIKit

/// Your Recording (s/rec.ts, s/rec-group.ts, s/rec-revise.ts): the parts in order, each played, renamed, trimmed, split,
/// moved or thrown away, with Record Another Part, Hand In Recording and Add Link. Returned for revision it
/// shows what to fix and the teacher's comments on each part, with Record Again and Send Again. Once sent, what went
/// and Unsend while the teacher has not started.
struct RecordingView: View {
  let recording: Recording
  @State private var recordingNow = false
  @State private var redoing: RecPart?
  @State private var pasting = false
  @State private var renaming: RecPart?
  @State private var newName = ""
  @State private var editing: (part: RecPart, mode: PartEditor.Mode)?
  @State private var choosingWho: RecPart?
  @State private var transcribing = false
  @State private var askingToUnsend = false
  @State private var onlyMine = false
  @State private var feedback: RecFeedback?
  @State private var groupScreen: TeamScreen.Start?
  /// Recording Stopped is showing.
  @State private var stopped = false
  @Environment(Session.self) private var session

  /// Work Together, while nothing is sent (s/team.ts): a group records one recording.
  private var team: TeamWork? {
    recording.canChange && !recording.isRevising ? session.handIns?.team(recording.piece) : nil
  }

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(recording.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text(standing).font(.subheadline).foregroundStyle(Color.ink2)
      }
      if recording.rec == nil, !recording.message.isEmpty {
        DidNotLoad(title: "Recording Not Loaded") { await recording.read() }
      } else if recording.rec == nil {
        ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
      } else {
        content
      }
    }
    .navigationTitle(recording.isRevising ? "Returned for Revision" : "Recording")
    .navigationBarTitleDisplayMode(.inline)
    .task {
      await recording.read()
      if recording.isRevising { feedback = await recording.readFeedback() }
      await recording.findLeft()
      stopped = recording.left != nil
    }
    .onAppear { recording.isShown = true }
    .onDisappear {
      recording.isShown = false
      recording.player.stop()
    }
    .task { await team?.load() }
    .navigationDestination(item: $groupScreen) { _ in
      if let team {
        TeamScreen(
          team: team, title: recording.title, open: $groupScreen, recording: true, parts: recording.parts.count)
      }
    }
    .onChange(of: groupScreen) { if groupScreen == nil { Task { await recording.read() } } }
    .sheet(isPresented: $recordingNow) { RecorderSheet(recording: recording, replacing: nil) }
    .sheet(isPresented: $stopped) {
      if let saved = recording.left {
        RecordingStopped(recording: recording, saved: saved) {
          Task {
            try? await Task.sleep(for: .milliseconds(500))
            recordingNow = true
          }
        }
      }
    }
    .sheet(item: $redoing) { RecorderSheet(recording: recording, replacing: $0) }
    .sheet(isPresented: $pasting) { LinkSheet(recording: recording) }
    .sheet(isPresented: $transcribing) { TranscriptSheet(recording: recording) }
    .sheet(item: $choosingWho) { WhoSheet(recording: recording, part: $0) }
    .sheet(isPresented: .init(get: { editing != nil }, set: { if !$0 { editing = nil } })) {
      if let editing { PartEditor(recording: recording, part: editing.part, mode: editing.mode) }
    }
    .alert("Rename Part", isPresented: .init(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
      TextField("Name", text: $newName)
      Button("Save") { if let part = renaming { Task { await recording.rename(part, newName) } } }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("Up to 30 characters.")
    }
    .alert("Withdraw Recording?", isPresented: $askingToUnsend) {
      Button("Withdraw", role: .destructive) { Task { await recording.unsend() } }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("The recording returns here so you can change it. Hand it in again when it is ready.")
    }
  }

  @ViewBuilder private var content: some View {
    let link = recording.isSent ? recording.rec?.link : nil
    if recording.isRevising { revise }
    if let team, team.offered { TeamBlock(team: team, open: $groupScreen) }
    if let banner = recording.newBanner, !recording.isSent { newBanner(banner) }
    if recording.takesRecording, link == nil, !recording.parts.isEmpty || !recording.uploads.isEmpty { parts }
    if let link { sentLink(link) }
    if recording.canChange, recording.parts.isEmpty, recording.uploads.isEmpty { aim }
    buttons
  }

  /// "Saved · Not Handed In", "Sent to Your Teacher · Dec 4, 12:11 PM", "With Jordan".
  private var standing: String {
    let when = Day.moment(recording.rec?.sent_at).map(Day.withTime) ?? ""
    let state =
      switch recording.status {
      case "sent": ["Handed In", when].filter { !$0.isEmpty }.joined(separator: " · ")
      case "returned": "Returned"
      case "revise": "Returned for Revision"
      case "draft": "Saved · Not Handed In"
      default: recording.isOpen ? "Nothing Recorded Yet" : "This assignment is closed"
      }
    return [state, together].filter { !$0.isEmpty }.joined(separator: " · ")
  }

  /// "With Jordan", or "Your Group · 8".
  private var together: String {
    let members = recording.rec?.members ?? []
    guard members.count > 1 else { return "" }
    if members.count == 2, let other = members.first(where: { $0.id != recording.rec?.me }) {
      return "With " + recording.firstName(other.id)
    }
    return "Your Group · \(members.count)"
  }

  /// What the teacher wants fixed, and by when.
  @ViewBuilder private var revise: some View {
    let fix = recording.rec?.revise?.what_to_fix ?? ""
    let by = Day(recording.rec?.revise?.revise_by).map { "Hand it in again by " + $0.withWeekday + "." } ?? ""
    if !fix.isEmpty { Said(text: fix) }
    if !by.isEmpty { Text(by).fontWeight(.semibold) }
  }

  private func newBanner(_ banner: (title: String, from: String)) -> some View {
    HStack(spacing: 12) {
      Image(systemName: "sparkles").font(.title3).foregroundStyle(Color.action)
      VStack(alignment: .leading, spacing: 2) {
        Text(banner.title).fontWeight(.semibold)
        Text("From " + banner.from).font(.subheadline).foregroundStyle(Color.ink2)
      }
      Spacer()
      if let first = recording.newParts.first {
        Button("Play New Parts", systemImage: "play.fill") { Task { await recording.play(first) } }.buttonStyle(
          .bordered)
      }
    }
    .padding(16)
    .background(Color.said, in: .rect(cornerRadius: 16))
    .accessibilityElement(children: .combine)
  }

  private var parts: some View {
    let shown = onlyMine ? recording.parts.filter(recording.mine) : recording.parts
    return Card {
      HStack(alignment: .firstTextBaseline) {
        CardTitle(recording.parts.count == 1 ? "1 Part" : "\(recording.parts.count) Parts")
        Spacer()
        Text(length).font(.subheadline.monospacedDigit()).foregroundStyle(Color.ink2)
      }
      if recording.parts.count > 1 {
        let all = recording.player.playing == "all"
        Button(all ? "Stop" : "Play All", systemImage: all ? "stop.fill" : "play.fill") { recording.playAll() }
          .buttonStyle(.bordered).fontWeight(.semibold)
      }
      if (recording.rec?.members.count ?? 0) > 2 {
        Switcher(name: "Show", chosen: $onlyMine, choices: [("All", false), ("Mine", true)]).padding(.bottom, 8)
      }
      VStack(spacing: 0) {
        ForEach(shown, id: \.id) { part in
          PartRow(recording: recording, part: part, comments: comments(part), act: { act($0, part) })
          if part.id != shown.last?.id || !recording.uploads.isEmpty { Divider() }
        }
        ForEach(recording.uploads) { UploadRow(recording: recording, upload: $0) }
      }
    }
  }

  /// The teacher's comments that fall in a part, when it was returned for revision.
  private func comments(_ part: RecPart) -> [RecComment] {
    guard let feedback, let index = recording.parts.firstIndex(where: { $0.id == part.id }) else { return [] }
    let from = recording.parts.prefix(index).reduce(0) { $0 + Recording.keptMs($1) }
    return feedback.on(from, Recording.keptMs(part), last: index == recording.parts.count - 1)
  }

  private func act(_ action: PartRow.Action, _ part: RecPart) {
    switch action {
    case .rename:
      newName = part.name ?? ""
      renaming = part
    case .trim: editing = (part, .trim)
    case .cut: editing = (part, .cut)
    case .split: editing = (part, .split)
    case .up: Task { await recording.move(part, by: -1) }
    case .down: Task { await recording.move(part, by: 1) }
    case .who: choosingWho = part
    case .again:
      recording.player.stop()
      redoing = part
    }
  }

  /// "4:05 of about 8:00"
  private var length: String {
    let total = Recording.clock(recording.totalMs)
    guard let target = recording.rec?.target_ms, target > 0 else { return total }
    return total + " of about " + Recording.clock(target)
  }

  /// What the teacher asked for, before anything is recorded.
  private var aim: some View {
    let target = recording.rec?.target_ms ?? 0
    let minutes = Int((Double(target) / 60_000).rounded())
    let length = target > 0 ? "Aim for about \(minutes) \(minutes == 1 ? "minute" : "minutes"). " : ""
    return Text(
      length + (recording.takesRecording ? "You can record in parts. Each part is saved automatically." : ""))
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
          ChooseSoundFile(recording: recording)
        }
        if !recording.parts.isEmpty {
          BigButton(
            recording.isRevising ? "Hand In Again" : "Hand In Recording", systemImage: "paperplane.fill",
            prominent: true,
            busy: recording.busy
          ) { Task { await recording.send(transcript: recording.transcript?.sending) } }
          BigButton(
            recording.transcript == nil ? "Create Transcript" : "View Transcript", systemImage: "text.quote"
          ) {
            transcribing = true
          }
        }
        if recording.takesLink, !recording.isRevising {
          BigButton(recording.takesRecording ? "Add Link" : "Add Link", systemImage: "link") {
            pasting = true
          }
        }
      } else if recording.status == "sent", recording.rec?.can_unsend == true {
        BigButton("Withdraw", systemImage: "arrow.uturn.backward", busy: recording.busy) { askingToUnsend = true }
      } else if !recording.isOpen, !recording.isSent {
        Locked(words: "This assignment is closed")
      }
      if !recording.message.isEmpty { Message(text: recording.message) }
    }
  }
}
