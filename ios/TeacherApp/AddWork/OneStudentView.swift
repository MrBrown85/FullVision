import FullVisionKit
import SwiftUI

/// Add Work for one student (teacher-mobile/add-work.ts): a photo of each page, then Save and Grade, or Save and Next
/// through the students with nothing in. When work is already in: Add as More Pages, Replace Them or Skip.
struct OneStudentView: View {
  let assessment: String
  let start: String
  let walks: Bool
  /// Files shared for this student, read when the screen opens.
  var shared: [Data] = []
  let grade: (String) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var pile: [String] = []
  @State private var at = 0
  @State private var who: One?
  @State private var next: One?
  @State private var pages: [PageReading.Page] = []
  @State private var source: PageSource?
  @State private var busy = false
  @State private var said = ""
  @State private var conflict: Conflict?
  /// Done was tapped with photos taken: once they are saved, out rather than on to the next student.
  @State private var leaving = false

  struct One: Decodable, Sendable {
    let id: String, title: String, name: String, first: String, short: String
    /// The most pages one piece of work can have, and the sentence that says so.
    let most: Int, tooMany: String
  }
  struct Saved: Decodable, Sendable { let result: String, said: String, conflict: Waiting.Conflict? }
  struct Conflict: Identifiable {
    let about: Waiting.Conflict
    var id: String { about.line }
  }

  var body: some View {
    Screen {
      if let who {
        Pair {
          Text(who.name).font(.title2.bold()).accessibilityAddTraits(.isHeader)
        } trailing: {
          if walks { Text("\(at + 1) of \(pile.count)").foregroundStyle(Color.ink2) }
        }
        .padding(.top, 12)
        if pages.isEmpty, !busy { Text("Take a photo of each page.") } else { taken }
        if !said.isEmpty { Message(text: said) }
        if busy { ProgressView().frame(maxWidth: .infinity) }
        if pages.count < who.most { ways }
      }
    }
    .navigationTitle(who?.title ?? "Add Work")
    .navigationBarTitleDisplayMode(.inline)
    .navigationBarBackButtonHidden()
    .toolbar {
      ToolbarItem(placement: .cancellationAction) {
        Button(walks ? "Done" : "Cancel") { Task { await close() } }.disabled(busy)
      }
    }
    .safeAreaInset(edge: .bottom) { save }
    .interactiveDismissDisabled(busy || !pages.isEmpty)
    .pageSource($source) { await add($0, straightening: $1) }
    .sheet(
      item: $conflict, onDismiss: { leaving = false },
      content: { shown in
        ConflictSheet(
          student: who, assessment: assessment, conflict: shown.about, busy: busy, said: said,
          choose: { mode in Task { await send(mode) } }, skip: { Task { await goOn() } })
      }
    )
    .task {
      guard pile.isEmpty else { return }
      pile = walks ? await ask([String].self, "notIn(\(cell))") ?? [] : []
      if !pile.contains(start) { pile.insert(start, at: 0) }
      at = pile.firstIndex(of: start) ?? 0
      await meet()
      if !shared.isEmpty { await add(shared, straightening: true) }
    }
  }

  private var ways: some View {
    VStack(spacing: 10) {
      ForEach(PageSource.offered) { way in
        BigButton(
          way.rawValue, systemImage: way.icon, prominent: pages.isEmpty && way == PageSource.offered.first
        ) { source = way }
        .tint(pages.isEmpty && way == PageSource.offered.first ? .action : .actionOnTint)
      }
    }
    .disabled(busy)
  }

  private var taken: some View {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 100, maximum: 160), spacing: 12, alignment: .top)], spacing: 12) {
      ForEach(Array(pages.enumerated()), id: \.element.key) { at, page in
        Menu {
          if let whole = page.page.whole.first {
            Button("Use the Whole Photo", systemImage: "crop") {
              pages[at] = PageReading.Page(page: whole, sharpness: page.sharpness, codes: [])
            }
          }
          Button("Remove", systemImage: "trash", role: .destructive) { pages.remove(at: at) }
        } label: {
          VStack(spacing: 4) {
            Thumb(page: page.page, width: 100)
            Text("\(at + 1)").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink)
          }
        }
        .disabled(busy)
        .accessibilityLabel("Page \(at + 1), taken")
      }
    }
  }

  private var save: some View {
    let words = walks ? next.map { "Save and Next: \($0.short)" } ?? "Save" : "Save and Grade"
    return VStack(spacing: 8) {
      BigButton(words, systemImage: "checkmark", prominent: true, busy: busy) { Task { await send("new") } }
        .disabled(pages.isEmpty)
      if walks, pages.isEmpty, next != nil, let who {
        Button("Skip \(who.first)") { Task { await goOn() } }.frame(minHeight: 44)
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .background(.bar)
  }

  // MARK: What it asks of the data layer

  private var cell: String {
    [teacher.classID ?? "", assessment].map { Teacher.quote(teacher.current($0)) }.joined(separator: ", ")
  }

  private func ask<T: Decodable & SendableMetatype>(_ type: T.Type, _ call: String) async -> T? {
    try? await teacher.engine.value(type, "FullVisionTeacher.addWork." + call)
  }

  /// The student at `at`, and the next one after with nothing in.
  private func meet() async {
    who = await ask(One.self, "student(\(cell), \(Teacher.quote(pile[at])))")
    next = nil
    guard walks else { return }
    let waiting = Set(await ask([String].self, "notIn(\(cell))") ?? [])
    if let id = pile.dropFirst(at + 1).first(where: waiting.contains) {
      next = await ask(One.self, "student(\(cell), \(Teacher.quote(id)))")
    }
  }

  private func add(_ files: [Data], straightening: Bool) async {
    (busy, said) = (true, "")
    let got = await PageReading.read(files, scan: false, straightening: straightening) { _, _ in }
    let most = who?.most ?? 0
    let over = pages.count + got.pages.count > most
    pages += got.pages.prefix(max(most - pages.count, 0))
    said = got.refused ?? (over ? who?.tooMany ?? "" : "")
    busy = false
  }

  /// `mode`: 'new' (Save), 'add' or 'replace' (the choice when work is already in).
  private func send(_ mode: String) async {
    guard let who, !pages.isEmpty else { return }
    (busy, said) = (true, "")
    let saved = await ask(
      Saved.self, "save(\(cell), \(Teacher.quote(who.id)), '\(mode)', \(pages.js(teacher.engine)))")
    busy = false
    guard let saved, saved.result == "sent" else {
      said = saved.map(\.said) ?? "The photos couldn't be kept. Try again."
      if let about = saved?.conflict { conflict = Conflict(about: about) } else { leaving = false }
      return
    }
    teacher.changed()
    await goOn()
  }

  /// The grader on this work, the next student, or out.
  private func goOn() async {
    conflict = nil
    let saved = !pages.isEmpty
    (pages, said) = ([], "")
    guard walks else {
      if saved { grade(pile[at]) }
      return
    }
    guard !leaving, let next, let place = pile.firstIndex(of: next.id) else { return dismiss() }
    at = place
    await meet()
  }

  /// Done with photos taken and not saved: they are saved first. Cancel lets them go.
  private func close() async {
    guard walks, !pages.isEmpty else { return dismiss() }
    leaving = true
    await send("new")
  }
}

/// "Cece already sent 2 photos": what is in, and what to do with the new pages.
private struct ConflictSheet: View {
  let student: OneStudentView.One?
  let assessment: String
  let conflict: Waiting.Conflict
  let busy: Bool
  let said: String
  let choose: (String) -> Void
  let skip: () -> Void
  @Environment(Teacher.self) private var teacher
  @State private var pictures: [UIImage] = []
  @State private var replacing: Waiting.Conflict?

  var body: some View {
    Screen {
      Text(conflict.line).font(.title3.bold()).padding(.top, 24).accessibilityAddTraits(.isHeader)
      if !pictures.isEmpty {
        Flow {
          ForEach(Array(pictures.enumerated()), id: \.offset) { at, picture in
            Image(uiImage: picture).resizable().scaledToFit().frame(height: 96).clipShape(.rect(cornerRadius: 6))
              .accessibilityLabel("\(student?.first ?? "")’s page \(at + 1)")
          }
        }
      }
      Text(conflict.when).foregroundStyle(Color.ink2)
      if !said.isEmpty { Message(text: said) }
      if !conflict.onPaper {
        BigButton("Add as More Pages", systemImage: "plus", prominent: true, busy: busy) { choose("add") }
      }
      BigButton("Replace Them", systemImage: "arrow.2.squarepath") {
        if conflict.warning.isEmpty { choose("replace") } else { replacing = conflict }
      }
      .tint(.actionOnTint)
      .disabled(busy)
      BigButton("Skip \(student?.first ?? "")", systemImage: "forward", action: skip).tint(.actionOnTint).disabled(busy)
    }
    .presentationDetents([.medium, .large])
    .interactiveDismissDisabled(busy)
    .modifier(ReplaceAsk(about: $replacing) { choose("replace") })
    .task {
      guard let student, let course = teacher.classID else { return }
      let cell = [course, assessment, student.id].map { Teacher.quote(teacher.current($0)) }.joined(separator: ", ")
      let found = try? await teacher.engine.value([String].self, "FullVisionTeacher.addWork.thumbs(\(cell))")
      pictures = (found ?? []).compactMap { teacher.engine.picture($0).flatMap(UIImage.init(data:)) }
    }
  }
}
