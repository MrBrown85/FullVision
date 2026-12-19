import FullVisionKit
import StudentAPI
import SwiftUI

/// Answering a reflection: a page for each part, then sent.
struct QuestionsView: View {
  @Bindable var answering: Answering
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack(path: $answering.path) {
      Group {
        switch answering.step {
        case .opening: ProgressView("Opening your questions…").frame(maxWidth: .infinity, maxHeight: .infinity)
        case .refused(let words):
          ContentUnavailableView {
            Label("This Didn’t Open", systemImage: "exclamationmark.bubble")
          } description: {
            Text(words)
          } actions: {
            Button("Close") { dismiss() }.buttonStyle(.borderedProminent)
          }
        case .asking: PartView(answering: answering, at: 0)
        case .sent: SentView(answering: answering)
        }
      }
      .background(Color.page)
      .navigationTitle(answering.title)
      .navigationBarTitleDisplayMode(.inline)
      .navigationDestination(for: Int.self) { PartView(answering: answering, at: $0) }
      .toolbar {
        if answering.step != .sent {
          ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
        }
      }
    }
    .presentationSizing(.page)
    .onDisappear { answering.keep() }
  }
}

private struct SentView: View {
  let answering: Answering
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var shown = false

  var body: some View {
    ScrollView {
      VStack(spacing: 16) {
        Image(systemName: "checkmark.circle.fill").font(.system(size: 64)).foregroundStyle(LevelLook(3).line)
          .symbolEffect(.bounce, value: shown).accessibilityHidden(true)
        Text("Sent to Your Teacher").font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text("Thanks" + (session.firstName.isEmpty ? "" : ", " + session.firstName) + ".")
        if answering.goesHome { Text("Talk with your family about what you wrote. It will be part of your report.") }
        if session.demo != nil {
          Text("This is Demo Mode. Nothing was sent.").font(.footnote).foregroundStyle(Color.ink2)
        }
        BigButton("Done", systemImage: "checkmark", prominent: true) { dismiss() }.padding(.top, 8)
      }
      .multilineTextAlignment(.center)
      .padding(24)
      .padding(.top, 40)
      .frame(maxWidth: 520)
      .frame(maxWidth: .infinity)
    }
    .sensoryFeedback(.success, trigger: shown)
    .onAppear {
      shown = true
      AccessibilityNotification.Announcement("Sent to Your Teacher").post()
    }
  }
}

/// One part's questions, with how many are answered and the way on at the bottom.
private struct PartView: View {
  let answering: Answering
  let at: Int
  @FocusState private var typing: Bool

  private var part: ReflectionPart { answering.parts[at] }
  private var next: ReflectionPart? { at + 1 < answering.parts.count ? answering.parts[at + 1] : nil }

  var body: some View {
    ScrollViewReader { scroller in
      Form {
        intro
        ForEach(Array(answering.groups(part).enumerated()), id: \.offset) { _, group in
          heading(group)
          if !group.hasNothing {
            ForEach(group.questions, id: \.id) {
              QuestionSection(answering: answering, part: part, question: $0, typing: $typing)
            }
          }
        }
      }
      .listSectionSpacing(16)
      .scrollContentBackground(.hidden)
      .background(Color.page)
      .scrollDismissesKeyboard(.interactively)
      .task(id: answering.bringUp) {
        guard let id = answering.bringUp, part.questions.contains(where: { $0.id == id }) else { return }
        try? await Task.sleep(for: .milliseconds(350))
        withAnimation { scroller.scrollTo(id, anchor: .top) }
        answering.bringUp = nil
      }
    }
    .navigationTitle(part.kind == "goal_checkin" ? "My Goals" : part.title)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItemGroup(placement: .keyboard) {
        Spacer()
        Button("Done") { typing = false }.fontWeight(.semibold)
      }
    }
    .safeAreaInset(edge: .bottom) { if !typing { bar } }
  }

  private var bar: some View {
    let count = answering.count
    return VStack(spacing: 10) {
      if let message = answering.message {
        Message(text: message).padding(.top, -12).frame(maxWidth: .infinity, alignment: .leading)
      }
      if count.all > 0 {
        ProgressView(value: Double(count.done), total: Double(count.all)) {
          Text("\(count.done) of \(count.all) answered").font(.footnote).foregroundStyle(Color.ink2)
        }
        .animation(.snappy, value: count.done)
      }
      if let next {
        BigButton(
          "Next: " + (next.kind == "goal_checkin" ? "My Goals" : next.title), systemImage: "arrow.right",
          prominent: true
        ) {
          answering.path.append(at + 1)
        }
      } else {
        BigButton("Send to My Teacher", systemImage: "paperplane", prominent: true, busy: answering.isSending) {
          Task { await answering.send() }
        }
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .frame(maxWidth: 720)
    .frame(maxWidth: .infinity)
    .background(.bar)
  }

  @ViewBuilder private var intro: some View {
    let theme = part.theme?.trimmed ?? ""
    if part.kind == "core_reflection" {
      banner {
        VStack(alignment: .leading, spacing: 6) {
          if !kicker.isEmpty { Text(kicker).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2) }
          Text(theme.isEmpty ? part.title : theme).font(.title2.bold()).accessibilityAddTraits(.isHeader)
          Text("This is about you, not your marks. Your family will see what you write here.")
        }
      }
    } else if part.kind == "custom", !theme.isEmpty {
      banner { Text(theme) }
    }
  }
  /// Words above the cards, in the page's own type rather than a list header's.
  private func banner(@ViewBuilder _ words: () -> some View) -> some View {
    Section {
    } header: {
      words().font(.body).foregroundStyle(Color.ink).textCase(nil).frame(maxWidth: .infinity, alignment: .leading)
    }
  }
  /// "Personal & Social · Grade 8"
  private var kicker: String {
    let groups = Set(
      part.questions.filter { $0.kind == "scale4" }.flatMap { $0.core_ids ?? [] }.compactMap { Core.named($0)?.group })
    return [groups.count == 1 ? groups.first! : "", part.grade.map { "Grade \($0)" } ?? ""].filter { !$0.isEmpty }
      .joined(separator: " · ")
  }

  @ViewBuilder private func heading(_ group: Answering.Group) -> some View {
    switch group.kind {
    case .plain: EmptyView()
    case .core: banner { CardTitle("My Core Competency Goal") }
    case .course(let goal):
      Section {
        VStack(alignment: .leading, spacing: 8) {
          Text("My \(answering.course) Goal").font(.title3.bold()).accessibilityAddTraits(.isHeader)
          if group.hasNothing {
            Text("You haven’t written a \(answering.course) goal yet, so there is nothing to check on here.")
          } else {
            Text(Day(goal?.at).map { "You wrote in \($0.month)" } ?? "You wrote").font(.footnote.weight(.semibold))
              .foregroundStyle(Color.ink2)
            Said(text: goal?.text ?? "")
          }
        }
      }
    }
  }
}
