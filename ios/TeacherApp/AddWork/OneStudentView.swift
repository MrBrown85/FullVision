import FullVisionKit
import SwiftUI
import TeacherKit

/// Add Work for one student: a photo of each page, then Save and Grade, or Save and Next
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
  @State private var pile: [Door.StudentId] = []
  @State private var at = 0
  @State private var who: Rules.PhoneOne?
  @State private var next: Rules.PhoneOne?
  @State private var pages: [PageReading.Page] = []
  @State private var source: PageSource?
  @State private var busy = false
  @State private var said = ""
  @State private var conflict: Conflict?
  /// Done was tapped with photos taken: once they are saved, out rather than on to the next student.
  @State private var leaving = false

  struct Conflict: Identifiable {
    let about: Rules.PhoneAlreadyIn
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
        if pages.count < Int(who.mostPages) { ways }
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
          student: who, cell: cell(pile[at]), conflict: shown.about, busy: busy, said: said,
          choose: { mode in Task { await send(mode) } }, skip: { Task { await goOn() } })
      }
    )
    .task {
      guard pile.isEmpty else { return }
      let first = Door.StudentId(rawValue: teacher.current(start))
      pile = walks ? await notIn() : []
      if !pile.contains(first) { pile.insert(first, at: 0) }
      at = pile.firstIndex(of: first) ?? 0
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
              pages[at] = PageReading.Page(page: whole)
            }
          }
          Button("Remove", systemImage: "trash", role: .destructive) { pages.remove(at: at) }
        } label: {
          VStack(spacing: 4) {
            Thumb(image: UIImage(data: page.page.thumb), width: 100)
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
      BigButton(words, systemImage: "checkmark", prominent: true, busy: busy) { Task { await send(.new) } }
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

  private func cell(_ student: Door.StudentId) -> Door.Cell {
    Door.Cell(
      classId: Door.ClassId(rawValue: teacher.current(teacher.classID ?? "")),
      studentId: Door.StudentId(rawValue: teacher.current(student.rawValue)),
      assessmentId: Door.AssessmentId(rawValue: teacher.current(assessment)))
  }

  private func notIn() async -> [Door.StudentId] {
    let place = cell(Door.StudentId(rawValue: start))
    return (try? await teacher.door.rules.readPhoneNotIn(place.classId, assessmentId: place.assessmentId)) ?? []
  }

  private func one(_ student: Door.StudentId) async -> Rules.PhoneOne? {
    (try? await teacher.door.rules.readPhoneOne(cell(student))) ?? nil
  }

  /// The student at `at`, and the next one after with nothing in.
  private func meet() async {
    who = await one(pile[at])
    next = nil
    guard walks else { return }
    let waiting = Set(await notIn())
    if let id = pile.dropFirst(at + 1).first(where: waiting.contains) { next = await one(id) }
  }

  private func add(_ files: [Data], straightening: Bool) async {
    (busy, said) = (true, "")
    let got = await PageReading.read(files, scan: false, straightening: straightening) { _, _ in }
    let most = Int(who?.mostPages ?? 0)
    let over = pages.count + got.pages.count > most
    pages += got.pages.prefix(max(most - pages.count, 0))
    said = got.refused?.words ?? (over ? who?.tooMany ?? "" : "")
    busy = false
  }

  /// `how`: new (Save), add or replace (the choice when work is already in, about the work it was made for).
  private func send(_ how: Door.HowAdded) async {
    guard !pages.isEmpty else { return }
    (busy, said) = (true, "")
    let saved = try? await teacher.door.rules.phoneOneSaved(
      cell(pile[at]), how: how, seen: conflict?.about.seen ?? "", made: pages.map { $0.made(teacher.door) })
    busy = false
    guard let saved, saved.isSaved else {
      said = saved.map(\.said) ?? "The photos couldn't be kept. Try again."
      if let about = saved?.alreadyIn { conflict = Conflict(about: about) } else { leaving = false }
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
      if saved { grade(pile[at].rawValue) }
      return
    }
    guard !leaving, let next, let place = pile.firstIndex(of: next.studentId) else { return dismiss() }
    at = place
    await meet()
  }

  /// Done with photos taken and not saved: they are saved first. Cancel lets them go.
  private func close() async {
    guard walks, !pages.isEmpty else { return dismiss() }
    leaving = true
    await send(.new)
  }
}

/// "Cece already sent 2 photos": what is in, and what to do with the new pages.
private struct ConflictSheet: View {
  let student: Rules.PhoneOne?
  let cell: Door.Cell
  let conflict: Rules.PhoneAlreadyIn
  let busy: Bool
  let said: String
  let choose: (Door.HowAdded) -> Void
  let skip: () -> Void
  @Environment(Teacher.self) private var teacher
  @State private var pictures: [UIImage] = []
  @State private var replacing: Rules.ReplaceQuestion?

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
      if conflict.mayAdd {
        BigButton("Add as More Pages", systemImage: "plus", prominent: true, busy: busy) { choose(.add) }
      }
      BigButton("Replace Them", systemImage: "arrow.2.squarepath") {
        if let question = conflict.question { replacing = question } else { choose(.replace) }
      }
      .tint(.actionOnTint)
      .disabled(busy)
      if conflict.question == nil, !conflict.warning.isEmpty {
        Text(conflict.warning).font(.subheadline).foregroundStyle(Color.missing)
      }
      BigButton("Skip \(student?.first ?? "")", systemImage: "forward", action: skip).tint(.actionOnTint).disabled(busy)
    }
    .halfSheet()
    .interactiveDismissDisabled(busy)
    .modifier(ReplaceAsk(about: $replacing) { choose(.replace) })
    .task {
      for id in conflict.pageIds {
        if let picture = await teacher.picture(cell, id, .thumb) { pictures.append(picture) }
      }
    }
  }
}
