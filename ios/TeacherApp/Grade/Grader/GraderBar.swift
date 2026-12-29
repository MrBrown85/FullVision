import FullVisionKit
import SwiftUI
import TeacherKit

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
          if let piece = grading.page?.piece, !piece.isEmpty { Text(piece).font(.caption).lineLimit(1) }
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
              Text(page.piece.isEmpty ? page.name : page.piece).foregroundStyle(Color.ink)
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
    .halfSheet()
  }
}

/// ⋯: a status, a member graded separately or put back, Competencies or Rubric, and Unsubmit.
private struct MoreMenu: View {
  let grading: Grading
  private static let statuses: [(Door.Status, String)] = [
    (.late, "Late"), (.missing, "Missing"), (.excused, "Excused"),
  ]

  var body: some View {
    Menu {
      if let page = grading.page, let card = grading.card { items(page, card) }
    } label: {
      Label("More", systemImage: "ellipsis")
    }
  }

  @ViewBuilder private func items(_ page: GradePage, _ card: Rules.PhoneGradeCard) -> some View {
    ForEach(card.people, id: \.studentId) { person in
      if person.name.isEmpty {
        statuses(page, person)
      } else {
        Menu(person.name) {
          statuses(page, person)
          Button("Grade Separately", systemImage: "person") { separate(page, person.studentId) }
        }
      }
    }
    Section {
      if card.isSeparate {
        Button("Back to Group Grade", systemImage: "person.2") { Task { await askBack(page) } }
      }
      if !card.otherView.isEmpty {
        Button(card.otherView, systemImage: "list.bullet") { grading.switchView(page) }
      }
      if card.mayUnsubmit {
        Button("Unsubmit", systemImage: "arrow.uturn.backward", role: .destructive) {
          Task { await askUnsubmit(page) }
        }
      }
    }
  }

  private func statuses(_ page: GradePage, _ person: Rules.PhonePerson) -> some View {
    ForEach(Self.statuses, id: \.0) { status, title in
      Toggle(
        title,
        isOn: Binding(
          get: { person.status == status }, set: { _ in grading.setStatus(page, person.studentId, status) }))
    }
  }

  private func separate(_ page: GradePage, _ student: Door.StudentId) {
    guard let cell = grading.cell(page, student) else { return }
    Task { try? await grading.rules.cardGradeSeparately(cell) }
  }

  /// Asked first when the group's marks take the place of the student's own.
  private func askBack(_ page: GradePage) async {
    guard let cell = grading.cell(page) else { return }
    let back: @MainActor () async -> Void = {
      grading.say((try? await grading.rules.rejoined(cell)) ?? nil)
    }
    let asks: Rules.GraderQuestion?
    do { asks = try await grading.rules.backQuestion(cell) } catch { return }
    guard let asks else { return await back() }
    grading.question = .init(asks: Asks(title: asks.title, message: asks.message), button: asks.yes, yes: back)
  }

  /// The question says what is gone for good, which for writing is read first.
  private func askUnsubmit(_ page: GradePage) async {
    guard let cell = grading.cell(page), let asks = (try? await grading.rules.unsubmitAsked(cell)) ?? nil else {
      return
    }
    let words = Asks(title: asks.title, message: asks.message)
    grading.question = .init(asks: words, button: "Unsubmit", cancel: "Keep It", deletes: true) {
      try? await grading.teacher.door.unsubmit(cell)
    }
  }
}

extension Grading {
  /// A status set, or taken off when it is on. Undo puts back the one before.
  func setStatus(_ page: GradePage, _ student: Door.StudentId, _ status: Door.Status) {
    Task {
      await save(page, student) { rules, cell, _ in try await rules.phoneStatusPicked(cell, status: status) }
    }
  }
}
