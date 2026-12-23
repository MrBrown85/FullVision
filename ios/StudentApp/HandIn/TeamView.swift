import FullVisionKit
import StudentAPI
import SwiftUI

/// Work Together on Check and Hand In (s/team-view.ts, blockHtml): Create Group and Join Group, or the way back
/// into the group the student is in.
struct TeamBlock: View {
  let team: TeamWork
  @Binding var open: TeamScreen.Start?

  var body: some View {
    Card {
      Label("Work Together", systemImage: "person.2.fill").font(.title3.bold()).accessibilityAddTraits(.isHeader)
      if team.asksFirst, !team.isIn {
        Text("Your teacher must approve the group.").foregroundStyle(Color.ink2).padding(.top, 4)
      }
      if team.team?.state == .no {
        Text(TeamWork.refused).padding(.top, 8)
      }
      Group {
        if team.isIn {
          Button {
            open = .group
          } label: {
            HStack(spacing: 12) {
              Image(systemName: "person.3.fill").font(.title2).foregroundStyle(Color.action)
              VStack(alignment: .leading, spacing: 2) {
                Text("Your Group").fontWeight(.semibold)
                Text(team.summary).font(.subheadline).foregroundStyle(Color.ink2)
              }
              Spacer()
              Chevron()
            }
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityHint("Opens your group")
        } else {
          VStack(spacing: 10) { buttons }
        }
      }
      .padding(.top, 12)
      if let message = team.message, open == nil { Message(text: message) }
    }
  }

  @ViewBuilder private var buttons: some View {
    BigButton("Create Group", systemImage: "plus", busy: team.busy) {
      Task {
        await team.start()
        if team.isIn { open = .group }
      }
    }
    BigButton("Join Group", systemImage: "person.badge.plus") {
      team.clearMessage()
      open = .join
    }
  }
}

/// The group's own screen (artboards 59, 60, 70): its code and people, or the code to type to join one.
struct TeamScreen: View {
  enum Start: Hashable { case group, join }

  let team: TeamWork
  let title: String
  @Binding var open: Start?
  /// On a piece that takes a recording: Start Group Recording, and the parts already made go into the group.
  var recording = false
  var parts = 0
  @State private var typed = ""
  @State private var leaving = false
  @FocusState private var typing: Bool

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text("Work Together").font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text(title).foregroundStyle(Color.ink2)
      }
      .padding(.top, 8)
      if team.isIn { group } else { join }
    }
    .scrollDismissesKeyboard(.interactively)
    .navigationBarTitleDisplayMode(.inline)
    .onAppear { if team.isIn { team.watch() } }
    .onDisappear { team.stopWatching() }
    .onChange(of: team.team?.state) {
      // Left, or taken out by someone else: back to Check and Hand In.
      if open == .group, !team.isIn { open = nil }
      if team.isIn { team.watch() }
    }
  }

  // MARK: In a group

  @ViewBuilder private var group: some View {
    Card {
      CardTitle("Group Code")
      Text(team.team?.code.map { $0.map(String.init).joined(separator: " ") } ?? "")
        .font(.system(size: 44, weight: .bold, design: .monospaced))
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .accessibilityLabel("Code " + (team.team?.code.map { $0.map(String.init).joined(separator: " ") } ?? ""))
        .textSelection(.enabled)
      Text("Share this code with your group. They choose Join Group on this assignment and enter it.")
        .foregroundStyle(Color.ink2)
    }
    if team.team?.state == .asking {
      Card {
        Label("Waiting for Teacher Approval", systemImage: "clock").fontWeight(.semibold)
          .accessibilityAddTraits(.updatesFrequently)
      }
      Card {
        CardTitle("You Can Start Now")
        Text(
          "Work added here is shared with the group. If your teacher does not approve the group, each member keeps a copy."
        )
      }
    }
    Card {
      CardTitle(team.heading)
      ForEach(team.rows) { row in
        HStack(spacing: 12) {
          Image(systemName: row.isMe ? "person.crop.circle.fill" : "person.crop.circle")
            .font(.title2).foregroundStyle(row.isMe ? Color.action : Color.ink2)
          VStack(alignment: .leading, spacing: 2) {
            Text(row.name).fontWeight(.semibold)
            Text(row.when).font(.subheadline).foregroundStyle(Color.ink2)
          }
          Spacer()
          if !row.isMe {
            Button("Remove", role: .destructive) { Task { await team.remove(row.id) } }
              .buttonStyle(.bordered).controlSize(.small).tint(Color.missing)
              .accessibilityLabel("Remove " + row.name)
          }
        }
        .padding(.vertical, 6)
      }
    }
    if let message = team.message { Message(text: message) }
    BigButton(
      recording ? "Start Group Recording" : "Add Work",
      systemImage: recording ? "mic.fill" : "tray.and.arrow.up",
      prominent: true
    ) { open = nil }
    Button("Leave Group", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) { leaving = true }
      .foregroundStyle(Color.missing)
      .frame(maxWidth: .infinity)
      .padding(.top, 4)
      .confirmationDialog("Leave Group?", isPresented: $leaving, titleVisibility: .visible) {
        Button("Leave Group", role: .destructive) { Task { await team.leave() } }
      }
  }

  // MARK: Joining

  @ViewBuilder private var join: some View {
    Card {
      CardTitle("Group Code")
      TextField("Code", text: $typed)
        .font(.system(size: 34, weight: .bold, design: .monospaced))
        .multilineTextAlignment(.center)
        .textInputAutocapitalization(.characters)
        .autocorrectionDisabled()
        .keyboardType(.asciiCapable)
        .submitLabel(.join)
        .focused($typing)
        .modifier(Field())
        // Rewriting the box while the student types loses letters, so the code is tidied when it is used.
        .onChange(of: typed) { team.clearMessage() }
        .onSubmit { Task { await joinNow() } }
      if let message = team.message { Message(text: message) }
    }
    .onAppear { typing = true }
    if parts > 0 {
      Card {
        CardTitle("You Already Have " + (parts == 1 ? "1 Part" : "\(parts) Parts"))
        Text("Your recording joins the group with you. Group members can hear it as soon as you join.")
      }
    }
    BigButton("Join Group", systemImage: "person.badge.plus", prominent: true, busy: team.busy) {
      Task { await joinNow() }
    }
    .disabled(TeamWork.clean(typed).count < TeamWork.codeLength)
    Button("Create Group") {
      Task {
        await team.start()
        if team.isIn { open = .group }
      }
    }
    .frame(maxWidth: .infinity)
    .disabled(team.busy)
  }

  private func joinNow() async {
    await team.join(typed)
    if team.isIn { open = .group }
  }
}
