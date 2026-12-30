import AppKit
import SwiftUI
import TeacherKit
import WebKit

private typealias Labels = Rules.RubricPrintLabels

/// What Print Rubrics opens on: a piece of work, or a rubric, which another class's prints blank only.
struct PrintWork: Identifiable {
  let classId: Door.ClassId
  var assessmentId: Door.AssessmentId?
  var rubricId: Door.RubricId?
  /// The one student it opens on, from the Grader.
  var studentId: Door.StudentId?
  var isOther = false

  var id: String { "print|\(assessmentId?.rawValue ?? "")|\(rubricId?.rawValue ?? "")" }
  var asked: Rules.PrintAsked {
    Rules.PrintAsked(
      assessmentId: assessmentId, rubricId: rubricId, studentId: studentId, isBlank: isOther, onlyBlank: isOther)
  }
}

/// Print Rubrics while it is open: what the teacher chose, and what the page rules say of it
/// (features/rubric-print/web/printBox.ts). The sheets are the web's own, measured in a web view no one sees.
@MainActor @Observable
final class PrintRubricsModel {
  let work: PrintWork
  private(set) var wanted: Rules.RubricWanted?
  private(set) var box: Rules.RubricBox?
  private(set) var foot = ""
  /// The page in the picture, from 0.
  private(set) var page = 0
  private(set) var picture: NSImage?
  private(set) var isPrinting = false
  let talking: Talking
  @ObservationIgnored private(set) var paper: ReportPaper?
  /// The page on its way: one, however often a change has the box read again.
  @ObservationIgnored private var opening: Task<ReportPaper?, Never>?
  @ObservationIgnored private var drawn = ""
  @ObservationIgnored private var isClosed = false
  private let desk: Desk

  init(_ work: PrintWork, _ desk: Desk) { (self.work, self.desk, talking) = (work, desk, Talking(desk)) }

  private var rules: Rules { desk.door.rules }
  private var isWide: Bool { wanted?.size == "half" }
  /// A page of paper, in points.
  private var size: NSSize { isWide ? NSSize(width: 792, height: 612) : NSSize(width: 612, height: 792) }

  func close() {
    isClosed = true
    paper?.close()
  }

  /// It opens once the class's drafts and returned grades are here: until then what would print isn't known.
  func read() async {
    if wanted == nil { wanted = (try? await rules.openRubricBox(work.classId, asked: work.asked)) ?? nil }
    if paper == nil {
      let first = opening ?? Task { [desk] in await ReportPaper.open(desk.resources) }
      opening = first
      let made = await first.value
      if opening == first { (paper, opening) = (made, nil) }
    }
    guard let wanted, !isPrinting else { return }
    guard let now = (try? await rules.readRubricBox(work.classId, asked: work.asked, wanted: wanted)) ?? nil,
      wanted == self.wanted
    else { return }
    box = now
    page = min(page, max(0, Int(now.pages) - 1))
    await draw(now, wanted)
  }

  func did(_ does: Rules.RubricBoxDoes, _ text: String) {
    guard let was = wanted else { return }
    Task {
      wanted = try? await rules.rubricBoxDid(work.classId, asked: work.asked, wanted: was, does: does, text: text)
    }
  }

  func turn(to next: Int) {
    page = next
    Task { await show() }
  }

  /// Puts the sheets on the page, and shrinks their text until they fit.
  private func draw(_ box: Rules.RubricBox, _ wanted: Rules.RubricWanted) async {
    guard let paper else { return }
    if drawn != box.html {
      let fit = try? await paper.run(
        "\(paper.script)\ndocument.body.innerHTML = html;\nconst fit = fitSheets(document, size);\nreturn [fit.scale, fit.cutOff]",
        ["html": box.html, "size": wanted.size])
      let measured = (fit as? [Double]) ?? [1, 0]
      drawn = box.html
      foot =
        (try? await rules.rubricBoxFoot(
          work.classId, asked: work.asked, wanted: wanted, scale: measured[0], cutOff: measured[1])) ?? ""
    }
    await show()
  }

  private func show() async {
    guard let paper, let box, box.pages > 0 else { return picture = nil }
    picture = await paper.picture(of: page, size: size)
  }

  /// Asks about drafts it would leave out, then prints, and marks each scored student printed. Answers whether it was sent.
  func print(in panel: PrintPanel, over window: NSWindow?) async -> Rules.WorkTold?? {
    guard let wanted, let window else { return .none }
    // A Return waits for the server first. Closed or changed meanwhile, that print is no longer wanted.
    isPrinting = true
    let how = await talking.follow { [work] in try await $0.rubricPrintAsked(work.classId, wanted: wanted) }
    isPrinting = false
    guard !isClosed else { return .none }
    drawn = ""
    await read()
    if how == "failed" { foot = Labels.returnFailed }
    guard how == "print", wanted == self.wanted else { return .none }
    guard let box, let paper else { return .none }
    isPrinting = true
    defer { isPrinting = false }
    guard await paper.print(size, named: box.file, in: panel, over: window) else { return .none }
    let marked = (try? await rules.rubricPrinted(work.classId, wanted: wanted)) ?? nil
    return .some(marked.map { Rules.WorkTold.of(words: $0.words, lasts: 8000, change: $0.change, isReturn: false) })
  }
}

extension ReportPaper {
  /// A page as it will print.
  func picture(of page: Int, size: NSSize) async -> NSImage? {
    let scale = 96.0 / 72
    let place =
      (try? await run(
        "const at = document.querySelectorAll('[data-paper]')[page]?.getBoundingClientRect();"
          + "return at ? [at.x + scrollX, at.y + scrollY] : null", ["page": page])) as? [Double]
    guard let place, let view = printed else { return nil }
    let wide = NSRect(x: place[0], y: 0, width: size.width * scale, height: size.height * scale)
    view.frame = NSRect(x: 0, y: 0, width: max(816, wide.width), height: place[1] + wide.height)
    let shot = WKSnapshotConfiguration()
    shot.rect = NSRect(x: place[0], y: place[1], width: wide.width, height: wide.height)
    shot.snapshotWidth = NSNumber(value: Double(size.width))
    return try? await view.takeSnapshot(configuration: shot)
  }

  /// Prints every page, each with its margins on it, on letter paper this way up.
  func print(_ size: NSSize, named name: String, in panel: PrintPanel, over window: NSWindow) async -> Bool {
    guard let view = printed else { return false }
    let info = NSPrintInfo()
    info.paperSize = NSSize(width: 612, height: 792)
    info.orientation = size.width > size.height ? .landscape : .portrait
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (0, 0, 0, 0)
    let job = view.printOperation(with: info)
    job.jobTitle = name
    // WebKit prints nothing from a view with no size.
    job.view?.frame = NSRect(origin: .zero, size: info.paperSize)
    return await panel.run(job, window)
  }
}

/// Print Rubrics, or Print Scores: what to print, beside a picture of each page as it will come out.
struct PrintRubricsBox: View {
  let work: PrintWork
  let printed: (Rules.WorkTold?) -> Void
  @Environment(Desk.self) private var desk
  @State private var model: PrintRubricsModel?

  var body: some View {
    ZStack {
      if let model {
        PrintRubricsShown(model: model, printed: printed)
      } else {
        ProgressView()
      }
    }
    .frame(width: 860, height: 640)
    .task { if model == nil { model = PrintRubricsModel(work, desk) } }
    .onDisappear { model?.close() }
  }
}

private struct PrintRubricsShown: View {
  @Bindable var model: PrintRubricsModel
  let printed: (Rules.WorkTold?) -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.printPanel) private var printPanel
  @Environment(\.shutsBox) private var dismiss
  @State private var window: NSWindow?

  private struct Asked: Equatable {
    let version: Int
    let wanted: Rules.RubricWanted?
  }

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(model.box?.title ?? Labels.printRubrics).font(.system(size: Look.textXl, weight: .bold))
          .accessibilityAddTraits(.isHeader)
        Text(model.box?.about ?? "").foregroundStyle(.secondary).lineLimit(1)
        Spacer()
      }
      .padding(Look.space4)
      Divider()
      HStack(spacing: 0) {
        picture.frame(width: 400).frame(maxHeight: .infinity).background(Look.bg)
        Divider()
        if let box = model.box, let wanted = model.wanted {
          PrintRubricsChoices(box: box, wanted: wanted, model: model)
        } else {
          ProgressView().frame(maxWidth: .infinity)
        }
      }
      Divider()
      foot.padding(Look.space4)
    }
    .task { try? await desk.door.loadLevelWords() }
    .task(id: Asked(version: desk.version, wanted: model.wanted)) { await model.read() }
    .talks(model.talking)
    .background(WindowFound { window = $0 })
  }

  private var count: Int { Int(model.box?.pages ?? 0) }

  private var picture: some View {
    VStack(spacing: Look.space3) {
      if let shown = model.picture {
        Image(nsImage: shown).resizable().scaledToFit()
          .background(.white)
          .shadow(color: .black.opacity(0.2), radius: 6, y: 2)
          .frame(maxWidth: 370, maxHeight: 440)
          .accessibilityHidden(true)
      }
      HStack(spacing: Look.space3) {
        arrow("chevron.left", Rules.GradesPrintLabels.previousPage, to: model.page - 1)
        Text(count > 0 ? "Page \(model.page + 1) of \(count)" : Labels.nothing).monospacedDigit()
        arrow("chevron.right", Rules.GradesPrintLabels.nextPage, to: model.page + 1)
      }
    }
  }

  private func arrow(_ symbol: String, _ name: String, to page: Int) -> some View {
    Button(name, systemImage: symbol) { model.turn(to: page) }
      .labelStyle(.iconOnly).help(name).disabled(page < 0 || page >= count)
  }

  private var foot: some View {
    HStack {
      Text(model.foot).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
      Spacer()
      Button(Labels.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      Button(model.box?.print ?? Labels.printRubrics) {
        Task {
          guard case .some(let told) = await model.print(in: printPanel, over: window) else { return }
          printed(told)
          dismiss()
        }
      }
      .keyboardShortcut(.defaultAction)
      .disabled(count == 0 || model.isPrinting)
    }
  }
}

/// What to print, who for, how many to a page, and what each sheet carries.
private struct PrintRubricsChoices: View {
  let box: Rules.RubricBox
  let wanted: Rules.RubricWanted
  let model: PrintRubricsModel

  var body: some View {
    Form {
      if !box.kinds.isEmpty {
        Section(Labels.whatToPrint) {
          segments(Labels.rubrics, box.kinds, wanted.isBlank ? "blank" : "completed", .blank)
          if !box.works.isEmpty { pick(Labels.assessment, box.works, wanted.assessmentId?.rawValue ?? "", .work) }
          if wanted.isBlank {
            LabeledContent(Labels.copies) {
              HouseStepper(name: "\(Labels.copies): \(Int(wanted.copies))", isLeast: wanted.copies <= 1) {
                if wanted.copies < 40 { model.did(.copies, String(Int(wanted.copies) + 1)) }
              } less: {
                model.did(.copies, String(Int(wanted.copies) - 1))
              } middle: {
                Text("\(Int(wanted.copies))").frame(width: 40)
              }
            }
          }
        }
      }
      if !wanted.isBlank {
        Section(Labels.students) {
          pick(Labels.whichStudents, box.whos, box.who, .who)
          if !box.picks.isEmpty { PickedStudents(picks: box.picks, wanted: wanted, model: model) }
          segments(Labels.name, box.names, wanted.name, .name)
          if !box.printed.isEmpty {
            Text("\(Text(Labels.alreadyPrinted).bold()) \(box.printed)").fixedSize(horizontal: false, vertical: true)
          }
        }
      }
      Section(Labels.page) { segments(Labels.perPage, box.sizes, wanted.size, .size) }
      Section(Labels.include) {
        ForEach(box.parts) { part in
          Toggle(
            part.name,
            isOn: Binding {
              part.isOn
            } set: { _ in
              model.did(.part, part.id)
            })
        }
      }
    }
    .formStyle(.grouped)
    .toggleStyle(.houseTick)
  }

  private func pick(
    _ name: String, _ offers: [Rules.RubricOffer], _ chosen: String, _ does: Rules.RubricBoxDoes
  ) -> some View {
    HousePicker(name, selection: choice(chosen, does)) { ForEach(offers) { Text($0.name).tag($0.id) } }
  }

  private func segments(
    _ name: String, _ offers: [Rules.RubricOffer], _ chosen: String, _ does: Rules.RubricBoxDoes
  ) -> some View {
    Segments(name, selection: choice(chosen, does)) { ForEach(offers) { Text($0.name).tag($0.id) } }
  }

  private func choice(_ chosen: String, _ does: Rules.RubricBoxDoes) -> Binding<String> {
    Binding {
      chosen
    } set: {
      model.did(does, $0)
    }
  }
}

/// A tick for each student, by last name, with how their print stands.
private struct PickedStudents: View {
  let picks: [Rules.RubricPickLine]
  let wanted: Rules.RubricWanted
  let model: PrintRubricsModel
  @Environment(Desk.self) private var desk

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space1) {
        ForEach(picks) { one in
          HStack {
            Toggle(
              isOn: Binding {
                one.isPicked
              } set: { _ in
                model.did(.pick, one.id.rawValue)
              }
            ) { Text("\(one.name) \(Text(one.stands).foregroundStyle(Look.text2))") }
            .toggleStyle(.houseTick)
            Spacer(minLength: 0)
            if one.canUnmark, let work = wanted.assessmentId {
              Button(Labels.markNotPrinted) {
                Task {
                  try? await desk.door.markNotPrinted(model.work.classId, assessmentId: work, studentId: one.id)
                }
              }
              .buttonStyle(.bare).foregroundStyle(Look.link)
              .accessibilityLabel("\(Labels.markNotPrinted), \(one.name)")
            }
          }
        }
      }
    }
    .frame(height: 170)
    .accessibilityLabel(Labels.pickStudents)
  }
}

extension AssignmentsModel {
  /// Print Class Sheet: a reading benchmark's window showing, straight to the Mac's print window.
  func printSheet(_ id: Door.AssessmentId) { sheet = id }

  func printSheet(_ id: Door.AssessmentId, in panel: PrintPanel, over window: NSWindow?) async {
    guard let window, let paper = await ReportPaper.open(desk.resources) else { return }
    defer { paper.close() }
    guard let made = (try? await rules.readClassSheet(classId, assessmentId: id)) ?? nil else { return }
    _ = try? await paper.run(
      "document.body.innerHTML = `<div style=\"padding: 0.4in\">${html}</div>`", ["html": made.html])
    _ = await paper.print(NSSize(width: 612, height: 792), named: made.file, in: panel, over: window)
  }
}
