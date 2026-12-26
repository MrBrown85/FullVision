import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// Choose Assessments: which pieces the list and the feedback cards leave out. No grade changes with it.
struct ChooseWork: View {
  let model: PrintReportsModel
  @State private var typed = ""

  var body: some View {
    let shown = model.state?.choosing
    let wanted = typed.trimmingCharacters(in: .whitespaces)
    let work = shown?.work ?? []
    let found = work.filter { wanted.isEmpty || "\($0.name) \($0.about)".localizedCaseInsensitiveContains(wanted) }
    VStack(alignment: .leading, spacing: Look.space2) {
      BoxTitle(Labels.chooseAssessments)
      Text(shown?.listed ?? "").font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      HStack(spacing: Look.space3) {
        SearchField(
          label: Labels.searchAssessments, hint: Labels.searchAssessments, text: $typed, takesKeyboard: true)
        Text("Turn On Only:").foregroundStyle(Look.text2).fixedSize()
        GoButton(Labels.everything) { model.does("turnAllWork", "true") }.fixedSize()
        GoButton(Labels.turnAllOff) { model.does("turnAllWork", "false") }.fixedSize()
      }
      .font(.system(size: Look.textSm))
      .padding(.vertical, Look.space3)
      if found.isEmpty {
        Text(work.isEmpty ? PrintWords.noAssessments : PrintWords.noMatch)
          .foregroundStyle(Look.text2)
          .frame(maxWidth: .infinity)
          .padding(.vertical, Look.space6)
      }
      ScrollView {
        LazyVStack(spacing: 0) { ForEach(found, id: \.id, content: row) }
      }
      Text(PrintWords.missingAlways).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      HStack {
        Spacer()
        Button(Labels.done) { model.does("closeWork") }.buttonStyle(.main).keyboardShortcut(.defaultAction)
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .padding(.horizontal, Look.space6)
    .padding(.top, Look.space4)
    .padding(.bottom, Look.space5)
    .frame(width: 520, height: 658)
    .overlay(alignment: .bottom) { PrintMessage(model: model) }
    .onExitCommand { model.does("closeWork") }
  }

  private func row(_ piece: Rules.WorkShownToChoose) -> some View {
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.name).fontWeight(.medium).foregroundStyle(piece.isListed ? Look.text : Look.text2)
        Text(piece.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      Spacer(minLength: 0)
      Text(piece.result)
        .font(.system(size: Look.textSm, weight: piece.isMissing ? .semibold : .regular))
        .foregroundStyle(piece.isMissing ? Look.score1Text : Look.text2)
      Toggle(
        piece.name,
        isOn: Binding {
          piece.isListed
        } set: {
          model.does("turnWork", piece.id, "\($0)")
        }
      )
      .labelsHidden()
      .toggleStyle(.houseSwitch)
      .controlSize(.small)
      .disabled(piece.isHeld)
    }
    .padding(.horizontal, Look.space1)
    .padding(.vertical, 10)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 1) }
  }
}

/// Use This Wording in My Other Classes.
struct UseElsewhere: View {
  let elsewhere: Rules.WordingElsewhere
  let model: PrintReportsModel
  @State private var ticked: Set<Door.ClassId> = []

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      BoxTitle(Labels.useElsewhere)
      Text(elsewhere.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      ForEach(elsewhere.classes, id: \.id) { one in
        Toggle(
          isOn: Binding {
            ticked.contains(one.id)
          } set: {
            if $0 { ticked.insert(one.id) } else { ticked.remove(one.id) }
          }
        ) {
          VStack(alignment: .leading, spacing: 1) {
            Text(one.name)
            if one.isOwn {
              Text(elsewhere.replaces).font(.system(size: Look.textSm)).foregroundStyle(Look.score2Text)
            }
          }
        }
        .toggleStyle(.houseTick)
      }
      HStack {
        Spacer()
        Button(Labels.cancel) { model.closeElsewhere() }.keyboardShortcut(.cancelAction)
        Button(elsewhere.useIn.indices.contains(ticked.count) ? elsewhere.useIn[ticked.count] : "") {
          model.use(in: elsewhere.classes.map(\.id).filter(ticked.contains))
        }
        .buttonStyle(.main)
        .keyboardShortcut(.defaultAction)
        .disabled(ticked.isEmpty)
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .padding(Look.space5)
    .frame(width: 440)
  }
}

/// Print Reports: whose, on what paper, beside a picture of each page as it will come out
/// (features/print-reports/web/PrintBox.tsx).
struct ReportsPrintBox: View {
  let model: PrintReportsModel
  let write: (Door.StudentId) -> Void
  @State private var page = 0
  @State private var picture: SheetPaper?
  @Environment(\.printPanel) private var printPanel
  @FocusState private var isOnWho: Bool

  private static let tall: CGFloat = 400

  private struct Pictured: Equatable {
    let page: Int
    let box: Rules.PrintBoxShown?
    let paper: Rules.PaperSize?
    let version: Int
  }

  var body: some View {
    let box = model.state?.box
    PrintLook(title: Labels.printReports, about: box?.about ?? "", gap: Look.space3) {
      pictured(box)
    } settings: {
      if let box { settings(box) } else { ProgressView().frame(maxWidth: .infinity) }
    } said: {
      Text(box?.line ?? "")
    } buttons: {
      Button(Labels.cancel) { model.closeBox() }.keyboardShortcut(.cancelAction)
      Button(box?.print ?? Labels.print) { Task { await model.printBox(in: printPanel) } }
        .keyboardShortcut(.defaultAction)
        .disabled(box == nil || box?.isCounting == true || box?.pages == 0 || model.isPrinting)
    }
    .task { picture = await SheetPaper.open(model.desk.resources, page: "report-page") }
    .task(id: Pictured(page: page, box: box, paper: model.state?.paper, version: picture == nil ? 0 : 1)) {
      await draw()
    }
    .onChange(of: box?.who) { page = 0 }
    // Fewer pages, as Legal has: the last of them.
    .onChange(of: box?.pages) { _, now in if let now, now > 0, page >= Int(now) { page = Int(now) - 1 } }
    .box(
      isPresented: Binding {
        model.drafts != nil
      } set: {
        if !$0 { model.drafts = nil }
      }
    ) { if let drafts = model.drafts { DraftsQuestion(drafts: drafts, model: model) } }
    .asks(Labels.printReports, isPresented: Bindable(model).isAskingStale) {
      Button(Labels.print) { Task { await model.printNow(in: printPanel) } }
      Button(Labels.cancel, role: .cancel) {}
    } message: {
      Text(PrintWords.printAnyway)
    }
  }

  private func draw() async {
    guard let picture, let size = model.state?.paper, model.state?.box?.isCounting == false else { return }
    let html = await model.canvas.does("picture", ["\(page)"]) ?? ""
    let scale = Self.tall / (size == .legal ? 1342 : 1054)
    _ = try? await picture.view.callAsyncJavaScript(
      """
      document.body.innerHTML = html;
      document.documentElement.style.overflow = 'hidden';
      // Not `zoom`: WebKit draws no letter under 9 px in that, so a small page's words would run into each other.
      Object.assign(document.body.style, { width: '816px', transform: `scale(${scale})`, transformOrigin: '0 0' });
      """, arguments: ["html": html, "scale": scale], contentWorld: .defaultClient)
  }

  @ViewBuilder private func pictured(_ box: Rules.PrintBoxShown?) -> some View {
    let pages = Int(box?.pages ?? 0)
    if let picture {
      PaperShown(paper: picture)
        .frame(width: Self.tall * 816 / (model.state?.paper == .legal ? 1342 : 1054), height: Self.tall)
        .shaded(Look.shadowPanel)
        .accessibilityHidden(true)
    }
    PageTurns(
      words: pages > 0 ? "\(Labels.page) \(page + 1) of \(pages)" : "", at: page, count: pages,
      previous: Labels.previousPage, next: Labels.nextPage
    ) { page = $0 }
  }

  /// As the web's, a little taller than Print Grades' rows, since there are fewer.
  private static let row: CGFloat = 40

  @ViewBuilder private func settings(_ box: Rules.PrintBoxShown) -> some View {
    if model.hasNotReturned {
      Text(PrintWords.notReturned)
        .fontWeight(.semibold)
        .modifier(Warned())
        .spoken(PrintWords.notReturned)
    }
    if !box.warnings.isEmpty { warnings(box.warnings) }
    PrintPart(Labels.whatToPrint, hasLines: true) {
      PrintRow(Labels.reportSetup, least: Self.row) { Text(model.state?.panel.setup ?? "").bold() }
    }
    PrintPart(Labels.students, hasLines: true) {
      PrintRow(Labels.whichStudents, least: Self.row) {
        HousePicker(
          Labels.whichStudents,
          selection: Binding {
            box.who
          } set: {
            model.does("setWho", $0)
          }
        ) { ForEach(box.choices, id: \.id) { Text($0.name).tag($0.id) } }
        .focused($isOnWho)
        .onAppear { isOnWho = true }
      }
      PrintRow(Labels.name, least: Self.row) {
        Segments(
          Labels.name,
          selection: Binding {
            box.isFirstName
          } set: {
            model.does("setFirstName", "\($0)")
          }
        ) {
          Text(Labels.preferredName).tag(false)
          Text(Labels.firstName).tag(true)
        }
      }
    }
    paper
  }

  private var paper: some View {
    PrintPart(Labels.page, hasLines: true) {
      PrintRow(Labels.paper, least: Self.row) {
        Segments(
          Labels.paper,
          selection: Binding {
            model.state?.paper ?? .letter
          } set: {
            model.does("paper", $0.rawValue)
          }
        ) {
          Text(Labels.letter).tag(Rules.PaperSize.letter)
          Text(Labels.legal).tag(Rules.PaperSize.legal)
        }
      }
    }
  }

  private func warnings(_ warnings: [Rules.WarningShown]) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(Labels.beforeYouPrint).bold()
      ForEach(warnings, id: \.words) { warning in
        Text(warning.words)
        if !warning.fix.isEmpty, let first = warning.first {
          GoButton(warning.fix) {
            model.closeBox()
            write(first)
          }
        }
      }
    }
    .modifier(Warned())
  }

  /// Something to know before printing.
  private struct Warned: ViewModifier {
    func body(content: Content) -> some View {
      content
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.score2Text)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Look.score2Bg, in: .rect(cornerRadius: Look.radiusSm))
    }
  }
}

/// Asked before a report goes to a family without a grade the teacher hasn't returned yet. The keyboard starts on Cancel,
/// since a Return can't be undone.
private struct DraftsQuestion: View {
  let drafts: Rules.DraftsAsked
  let model: PrintReportsModel
  @Environment(\.printPanel) private var printPanel
  @FocusState private var isOnCancel: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      PartTitle(drafts.title)
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space2) {
          ForEach(drafts.pieces.indices, id: \.self) { at in
            VStack(alignment: .leading, spacing: 1) {
              Text(drafts.pieces[at].title).bold()
              Text(drafts.pieces[at].who).foregroundStyle(Look.text2)
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .frame(maxHeight: 280)
      .fixedSize(horizontal: false, vertical: true)
      Text(PrintWords.whyDrafts).fixedSize(horizontal: false, vertical: true)
      VStack(spacing: Look.space2) {
        Button(PrintWords.returnThenPrint) { Task { await model.returnThenPrint(in: printPanel) } }
          .buttonStyle(.main)
          .buttonSizing(.flexible)
        Button(Labels.printWithoutThem) { Task { await model.printWithoutDrafts(in: printPanel) } }
          .buttonSizing(.flexible)
        Button(Labels.cancel) { model.drafts = nil }.keyboardShortcut(.cancelAction).focused($isOnCancel)
          .buttonSizing(.flexible)
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .padding(Look.space5)
    .frame(width: 460)
    .onAppear { isOnCancel = true }
  }
}
