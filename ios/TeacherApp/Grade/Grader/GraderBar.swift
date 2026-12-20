import FullVisionKit
import SwiftUI

/// The grader's top bar: who is on screen, which opens the class list, the sync dot, and ⋯.
struct GraderBar: ToolbarContent {
  let grading: Grading
  @State private var listing = false

  var body: some ToolbarContent {
    ToolbarItem(placement: .principal) {
      Button {
        listing = true
      } label: {
        VStack(spacing: 0) {
          HStack(spacing: 4) {
            Text(grading.page?.name ?? "").font(.headline).lineLimit(1)
            Image(systemName: "chevron.down").font(.caption.weight(.semibold)).accessibilityHidden(true)
          }
          if let piece = grading.page?.piece { Text(piece).font(.caption).lineLimit(1) }
        }
        .foregroundStyle(Color.ink)
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .accessibilityHint("Opens the class list")
      .accessibilityShowsLargeContentViewer()
      .sheet(isPresented: $listing) { ClassList(grading: grading) }
    }
    ToolbarItemGroup(placement: .topBarTrailing) {
      SyncDot()
      MoreMenu(grading: grading)
    }
  }
}

/// Everyone in the grader, a tick on each one graded. A tap goes to them; a name held shows their first page.
private struct ClassList: View {
  let grading: Grading
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      ScrollViewReader { scroll in
        List(grading.pages) { page in
          Button {
            grading.at = page.id
            dismiss()
          } label: {
            HStack {
              Text(page.piece ?? page.name).foregroundStyle(Color.ink)
                .fontWeight(page.id == grading.at ? .semibold : .regular)
              Spacer()
              if page.graded {
                Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.ink2)
                  .accessibilityLabel("Graded")
              }
            }
            .contentShape(.rect)
          }
          .accessibilityAddTraits(page.id == grading.at ? .isSelected : [])
          .contextMenu {
            Button("Grade \(page.name)") {
              grading.at = page.id; dismiss()
            }
          } preview: {
            FirstPage(page: page).environment(grading.teacher)
          }
        }
        .onAppear { scroll.scrollTo(grading.at, anchor: .center) }
      }
      .navigationTitle(grading.card?.title ?? "")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .presentationDetents([.medium, .large])
  }
}

/// ⋯: a status, a member graded separately or put back, Competencies or Rubric, and Unsubmit.
private struct MoreMenu: View {
  let grading: Grading
  private static let statuses = [("LATE", "Late"), ("NS", "Missing"), ("EXC", "Excused")]

  var body: some View {
    Menu {
      if let page = grading.page, let more = grading.card?.more { items(page, more) }
    } label: {
      Label("More", systemImage: "ellipsis")
    }
  }

  @ViewBuilder private func items(_ page: GradePage, _ more: GradeCard.More) -> some View {
    ForEach(more.statuses) { person in
      if person.name.isEmpty {
        statuses(page, person)
      } else {
        Menu(person.name) {
          statuses(page, person)
          Button("Grade Separately", systemImage: "person") {
            Task { await grading.teacher.mark("gradeSeparately", page.aid, person.sid) }
          }
        }
      }
    }
    Section {
      if let rejoin = more.rejoin {
        Button("Back to Group Grade", systemImage: "person.2") { ask(page, rejoin) }
      }
      if let view = more.view {
        Button(view, systemImage: "list.bullet") { grading.switchView(page.aid) }
      }
      if let asks = more.unsubmit {
        Button("Unsubmit", systemImage: "arrow.uturn.backward", role: .destructive) {
          grading.question = .init(asks: asks, button: "Unsubmit", cancel: "Keep It", deletes: true) {
            let _: Bool? = await grading.teacher.grade("unsubmit", page.aid, page.sid)
            grading.teacher.changed()
          }
        }
      }
    }
  }

  @ViewBuilder private func statuses(_ page: GradePage, _ person: GradeCard.More.Status) -> some View {
    ForEach(Self.statuses, id: \.0) { value, title in
      Toggle(
        title,
        isOn: Binding(get: { person.status == value }, set: { _ in grading.setStatus(page.aid, person.sid, value) })
      )
      .disabled(value != "LATE" && value != person.status && !person.may)
    }
    if !person.hint.isEmpty { Text(person.hint) }
  }

  private func ask(_ page: GradePage, _ rejoin: GradeCard.More.Rejoin) {
    let back: @MainActor () async -> Void = {
      grading.say(await grading.teacher.mark("rejoin", page.aid, page.sid))
    }
    guard !rejoin.message.isEmpty else {
      Task { await back() }
      return
    }
    let asks = Asks(title: "Back to Group Grade?", message: rejoin.message)
    grading.question = .init(asks: asks, button: "Back to Group Grade", yes: back)
  }
}

extension Grading {
  /// A status set, or taken off when it is on. Undo puts back the one before.
  func setStatus(_ aid: String, _ sid: String, _ value: String) {
    let was = card?.more.statuses.first { $0.sid == sid }?.status ?? ""
    Task {
      guard let done = await teacher.mark("setStatus", aid, sid, value) else { return }
      say(done) { [teacher] in
        await teacher.mark("setStatus", aid, sid, was.isEmpty || was == value ? value : was)
      }
    }
  }
}
