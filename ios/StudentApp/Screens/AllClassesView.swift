import FullVisionKit
import StudentAPI
import SwiftUI

/// All Classes (Model/AllClasses.swift): the week along the top, then every class's work by when it is due, what came
/// back, new bulletins and reflections. A tap opens it in its class.
struct AllClassesView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @State private var day: Date?
  @State private var list: AllClasses?
  @State private var settings = false

  var body: some View {
    NavigationStack {
      Screen {
        if let list {
          week(list)
          if list.isEmpty {
            ContentUnavailableView(
              day == nil ? "All Caught Up" : "Nothing Due This Day", systemImage: "checkmark.circle",
              description: Text(day == nil ? "Nothing to do in any class." : "Pick another day, or tap it again."))
          }
          ForEach(list.groups) { group in section(group.title, missing: group.title == "Missing") { rows(group) } }
          if !list.back.isEmpty {
            section("Came Back") {
              ForEach(Array(list.back.enumerated()), id: \.element.id) { at, back in
                if at > 0 { Divider().padding(.leading, 52) }
                row(back.piece.title, back.course, "text.bubble") {
                  Glance.link(back.piece.id, back.piece.enrollment, "feedback")
                }
              }
            }
          }
          if !list.news.isEmpty {
            section("New Bulletins") {
              ForEach(Array(list.news.enumerated()), id: \.element.id) { at, news in
                if at > 0 { Divider().padding(.leading, 52) }
                row(news.news.body, news.course, "bubble.left") { Glance.link(nil, news.enrollment, "bulletins") }
              }
            }
          }
          if !list.reflect.isEmpty {
            section("Reflect") {
              ForEach(Array(list.reflect.enumerated()), id: \.element.id) { at, open in
                if at > 0 { Divider().padding(.leading, 52) }
                let words = open.reflect.open == 1 ? "1 to answer" : "\(open.reflect.open) to answer"
                row(open.reflect.next ?? "Reflect", open.course + " · " + words, "questionmark.bubble") {
                  Glance.link(nil, open.enrollment, "reflect")
                }
              }
            }
          }
        } else {
          ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
        }
        DemoNote()
      }
      .navigationTitle("All Classes")
      .navigationSubtitle("\(page.reply.classes.count) classes")
      .toolbarTitleDisplayMode(.inlineLarge)
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) { ClassesButton(page: page) }
        ToolbarItem(placement: .topBarTrailing) {
          Button("Settings", systemImage: "gearshape") { settings = true }.tint(.ink)
        }
      }
      .sheet(isPresented: $settings) { SettingsView(page: page) }
      .refreshable { await read() }
      .task { await read() }
      .onChange(of: day) { show() }
    }
  }

  private func read() async {
    show()
    await session.readEveryClass()
    show()
  }

  private func show() { list = session.allClasses(day: day) }

  /// Seven days from today, each with how much is due on it: a tap shows only that day, and again shows everything.
  private func week(_ list: AllClasses) -> some View {
    HStack(spacing: 4) {
      ForEach(list.week, id: \.day) { one in
        let picked = day.map { Calendar.current.isDate($0, inSameDayAs: one.day) } ?? false
        Button {
          day = picked ? nil : one.day
        } label: {
          VStack(spacing: 4) {
            Text(one.day.formatted(.dateTime.weekday(.narrow))).font(.caption.weight(.semibold))
              .foregroundStyle(picked ? .white : Color.ink2)
            Text(one.day.formatted(.dateTime.day())).font(.headline).foregroundStyle(picked ? .white : Color.ink)
            Circle().fill(one.count > 0 ? (picked ? Color.white : Color.action) : .clear).frame(width: 6, height: 6)
          }
          .frame(maxWidth: .infinity, minHeight: 64)
          .background(picked ? Color.action : .clear, in: .rect(cornerRadius: 12))
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(one.day.formatted(.dateTime.weekday(.wide).month().day()))
        .accessibilityValue(one.count == 1 ? "1 due" : "\(one.count) due")
        .accessibilityAddTraits(picked ? .isSelected : [])
      }
    }
    .padding(8)
    .background(.white, in: .rect(cornerRadius: 20))
    .shadow(color: .black.opacity(0.07), radius: 3, y: 1)
  }

  private func section(_ title: String, missing: Bool = false, @ViewBuilder rows: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.headline).foregroundStyle(missing ? Color.missing : Color.ink).accessibilityAddTraits(.isHeader)
      Card(padding: 0) { rows() }
    }
  }

  private func rows(_ group: AllClasses.Group) -> some View {
    ForEach(Array(group.rows.enumerated()), id: \.element.id) { at, one in
      if at > 0 { Divider().padding(.leading, 16) }
      // The date's words, unless the heading says them already (Missing under Missing).
      let when = Glance.when(one.item, on: Date())
      row(one.item.title, when == group.title ? one.course : one.course + " · " + when, nil) {
        Glance.link(one.item.id, one.item.enrollment, "piece")
      }
    }
  }

  /// A line: what it is, its class and when, and a tap that opens it where it lives.
  private func row(_ title: String, _ line: String, _ icon: String?, link: @escaping () -> URL) -> some View {
    Button {
      Task { await session.follow(link()) }
    } label: {
      HStack(spacing: 12) {
        if let icon { Image(systemName: icon).foregroundStyle(Color.action).frame(width: 24).accessibilityHidden(true) }
        VStack(alignment: .leading, spacing: 2) {
          Text(title).fontWeight(.semibold).foregroundStyle(Color.ink).lineLimit(2)
          Text(line).font(.subheadline).foregroundStyle(Color.ink2)
        }
        Spacer(minLength: 8)
        Chevron()
      }
      .padding(.horizontal, 16).padding(.vertical, 12)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

/// Beside the gear, with more than one class: All Classes, then each class, as Mail's Mailboxes are.
struct ClassesButton: View {
  let page: ClassPage

  var body: some View {
    Menu {
      ClassMenu(page: page)
    } label: {
      Label("Classes", systemImage: "square.stack")
    }
    .tint(.ink)
  }
}

struct ClassMenu: View {
  let page: ClassPage
  @Environment(Session.self) private var session

  var body: some View {
    Button("All Classes", systemImage: "square.stack") { session.showEveryClass() }
    Divider()
    ForEach(page.reply.classes, id: \.enrollment_id) { opened in
      let here = !session.everyClass && opened.enrollment_id == page.enrollment
      Button {
        Task { await session.switchClass(to: opened.enrollment_id) }
      } label: {
        if here { Label(opened.course.name, systemImage: "checkmark") } else { Text(opened.course.name) }
      }
    }
  }
}
