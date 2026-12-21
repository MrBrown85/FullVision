import FullVisionKit
import StudentAPI
import SwiftUI

/// The teacher's reflections: open now, done and coming up (s/page-reflections.ts).
struct ReflectView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @Environment(\.scenePhase) private var phase
  @ScaledMetric(relativeTo: .title3) private var mark = 24.0

  var body: some View {
    NavigationStack {
      Group {
        if let reflections = session.reflections, let list = reflections.list {
          if list.isEmpty { none } else { lists(reflections) }
        } else if session.reflections?.failed == true {
          DidNotLoad(title: "Your Reflections Didn’t Load") { await session.reflections?.read() }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else {
          ProgressView("Getting your reflections…").frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      .background(Color.page)
      .modifier(ClassHeader(page: page))
    }
    // One turned on in class shows when the student looks.
    .task(id: phase) { if phase == .active { await session.reflections?.read(olderThan: 20) } }
  }

  private var none: some View {
    ScrollView {
      ClassName(page: page)
      ContentUnavailableView(
        "No Reflections Yet", systemImage: "questionmark.bubble",
        description: Text("Reflections from your teacher will show here.")
      )
      .containerRelativeFrame(.vertical) { height, _ in height * 0.8 }
    }
  }

  private func lists(_ reflections: Reflections) -> some View {
    Screen {
      ClassName(page: page)
      let open = reflections.rows("open")
      if !open.isEmpty {
        heading("Open Now")
        ForEach(open, id: \.id) { row in card(row, reflections) }
      }
      rows("Done", reflections.rows("sent"), "checkmark.circle.fill", LevelLook(3).line)
      rows("Coming Up", reflections.rows("not_open_yet"), "clock", .ink2)
      DemoNote()
    }
    .animation(.snappy, value: reflections.rows("sent").count)
  }

  private func heading(_ text: String) -> some View {
    Text(text).font(.title3.bold()).padding(.top, 8).accessibilityAddTraits(.isHeader)
  }

  private func card(_ row: ReflectionRow, _ reflections: Reflections) -> some View {
    Card {
      if let until = Day(row.closes_on) {
        Label("Open until " + until.withWeekday, systemImage: "calendar").font(.subheadline.weight(.semibold))
          .foregroundStyle(LevelLook(2).text).padding(.bottom, 8)
      }
      Text(row.title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
      let about = [row.description ?? "", (row.minutes ?? 0) > 0 ? "About \(row.minutes!) minutes" : ""].filter {
        !$0.isEmpty
      }
      if !about.isEmpty { Text(about.joined(separator: "\n")).foregroundStyle(Color.ink2).padding(.top, 2) }
      let kept = reflections.started.contains(row.id)
      BigButton(kept ? "Continue" : "Start", systemImage: "square.and.pencil", prominent: true) {
        Task { await reflections.start(row, course: page.name) }
      }
      .accessibilityLabel((kept ? "Continue " : "Start ") + row.title)
      .padding(.top, 16)
    }
  }

  @ViewBuilder private func rows(_ title: String, _ list: [ReflectionRow], _ icon: String, _ colour: Color) -> some View
  {
    if !list.isEmpty {
      heading(title)
      Card {
        ForEach(Array(list.enumerated()), id: \.element.id) { at, row in
          if at > 0 { Divider().padding(.vertical, 12).padding(.leading, mark + 12) }
          HStack(spacing: 12) {
            Image(systemName: icon).font(.title3).foregroundStyle(colour).frame(width: mark).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
              Text(row.title).fontWeight(.semibold)
              Text(when(row)).font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          .accessibilityElement(children: .combine)
        }
      }
    }
  }

  private func when(_ row: ReflectionRow) -> String {
    row.state == "sent"
      ? Day(row.sent_at).map { "Submitted " + $0.withWeekday } ?? "Submitted"
      : Day(row.opens_on).map { "Opens " + $0.withWeekday } ?? "Coming up"
  }
}
