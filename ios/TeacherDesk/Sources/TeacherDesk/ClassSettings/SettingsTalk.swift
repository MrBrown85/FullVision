import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// What Class Settings keeps for each class while the app is open. Signing out empties it.
struct SettingsKept {
  /// Reporting terms typed and not saved.
  var terms: [Door.ClassId: Rules.TermsDraft] = [:]
  /// Who Check With a Student shows.
  var checked: [Door.ClassId: Door.StudentId] = [:]
  /// What to say on the next class that opens: how a class just made or restored went.
  var says = ""
  /// A class is being made or copied: the list says so.
  var isMaking = false
}

/// Class Settings' one question and one message at a time, whichever tab has something to say.
@MainActor @Observable
final class SettingsTalk {
  struct Question {
    let asks: Rules.SettingsQuestion
    /// Nil when there is only one answer.
    var no: String? = Labels.cancel
    var isDanger = false
    /// For one that waits to hear no as well.
    var said: (@MainActor () -> Void)?
    let yes: @MainActor () async -> Void
  }
  struct Told: Identifiable {
    let id = UUID()
    let words: String
    var undo: (@MainActor () async -> Void)?
  }

  var asked: Question?
  var told: Told?

  func say(_ words: String, undo: (@MainActor () async -> Void)? = nil) {
    told = words.isEmpty ? nil : Told(words: words, undo: undo)
  }

  /// Goes on at once when there is nothing to ask. When what to ask can't be known, nothing is done.
  func ask(
    _ asks: @autoclosure () async throws -> Rules.SettingsQuestion?, isDanger: Bool = false,
    yes: @escaping @MainActor () async -> Void
  ) async {
    do {
      guard let asks = try await asks() else { return await yes() }
      asked = Question(asks: asks, isDanger: isDanger, yes: yes)
    } catch {}
  }

  /// Something to know, with OK.
  func tell(_ words: Rules.SettingsQuestion) { asked = Question(asks: words, no: nil) {} }
}

struct SettingsTalks: ViewModifier {
  @Bindable var talk: SettingsTalk

  func body(content: Content) -> some View {
    let isAsking = Binding {
      talk.asked != nil
    } set: {
      if !$0 { talk.asked = nil }
    }
    content
      .alert(talk.asked?.asks.title ?? "", isPresented: isAsking, presenting: talk.asked) { asked in
        Button(asked.asks.yes, role: asked.isDanger ? .destructive : nil) { Task { await asked.yes() } }
        if let no = asked.no { Button(no, role: .cancel) { asked.said?() } }
      } message: {
        Text($0.asks.words.joined(separator: "\n"))
      }
      .overlay(alignment: .bottom) {
        if let told = talk.told {
          UndoMessage(words: told.words, undo: told.undo.map { undo in { act(undo) } })
            .id(told.id)
            .task(id: told.id) {
              try? await Task.sleep(for: .seconds(10))
              if !Task.isCancelled { talk.told = nil }
            }
        }
      }
  }

  private func act(_ undo: @escaping @MainActor () async -> Void) {
    talk.told = nil
    Task { await undo() }
  }
}

/// A white box with a title, and what stands beside the title (ui/Card.tsx).
struct SettingsCard<Beside: View, Inside: View>: View {
  let title: String
  @ViewBuilder var beside: Beside
  @ViewBuilder let inside: Inside

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack(spacing: Look.space3) {
        Text(title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Spacer(minLength: 0)
        beside
      }
      inside
    }
    .font(.system(size: Look.textBase))
    .padding(EdgeInsets(top: Look.space5, leading: Look.space6, bottom: Look.space6, trailing: Look.space6))
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Paper())
  }
}

extension SettingsCard where Beside == EmptyView {
  init(title: String, @ViewBuilder inside: () -> Inside) {
    self.init(title: title, beside: { EmptyView() }, inside: inside)
  }
}

/// The small grey words under a title or a choice.
struct Hint: View {
  let words: String
  init(_ words: String) { self.words = words }

  var body: some View {
    Text(words)
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// A name with its hint, and the control across from them.
struct SettingsChoice<Control: View>: View {
  let name: String
  let hint: String
  @ViewBuilder let control: Control

  var body: some View {
    HStack(spacing: Look.space4) {
      VStack(alignment: .leading, spacing: 2) {
        Text(name).fontWeight(.medium)
        if !hint.isEmpty { Hint(hint) }
      }
      Spacer(minLength: 0)
      control
    }
  }
}

/// Words to notice, in the house amber.
struct Notice<Inside: View>: View {
  @ViewBuilder let inside: Inside

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) { inside }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.noticeText)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.noticeBg, in: .rect(cornerRadius: Look.radiusSm))
  }
}
