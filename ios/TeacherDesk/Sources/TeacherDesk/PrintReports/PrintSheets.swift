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
    VStack(alignment: .leading, spacing: Look.space3) {
      PartTitle(Labels.chooseAssessments)
      Text(shown?.listed ?? "").foregroundStyle(Look.text2)
      HStack(spacing: Look.space2) {
        SearchField(
          label: Labels.searchAssessments, hint: Labels.searchAssessments, text: $typed, takesKeyboard: true)
        Button(Labels.everything) { model.does("turnAllWork", "true") }
        Button(Labels.turnAllOff) { model.does("turnAllWork", "false") }
      }
      if found.isEmpty { Text(work.isEmpty ? PrintWords.noAssessments : PrintWords.noMatch) }
      ScrollView {
        LazyVStack(spacing: 0) { ForEach(found, id: \.id, content: row) }
      }
      Text(PrintWords.missingAlways).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      HStack {
        Spacer()
        Button(Labels.done) { model.does("closeWork") }.keyboardShortcut(.defaultAction)
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .padding(Look.space5)
    .frame(width: 560, height: 620)
    .overlay(alignment: .bottom) { PrintMessage(model: model) }
    .onExitCommand { model.does("closeWork") }
  }

  private func row(_ piece: Rules.WorkShownToChoose) -> some View {
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: 1) {
        Text(piece.name).fontWeight(.semibold)
        Text(piece.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      .opacity(piece.isListed ? 1 : 0.55)
      Spacer(minLength: 0)
      Text(piece.result).foregroundStyle(piece.isMissing ? Look.noticeText : Look.text)
      Toggle(
        piece.name,
        isOn: Binding {
          piece.isListed
        } set: {
          model.does("turnWork", piece.id, "\($0)")
        }
      )
      .labelsHidden()
      .toggleStyle(.switch)
      .controlSize(.small)
      .disabled(piece.isHeld)
    }
    .padding(.vertical, 6)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }
}

/// Use This Wording in My Other Classes.
struct UseElsewhere: View {
  let elsewhere: Rules.WordingElsewhere
  let model: PrintReportsModel
  @State private var ticked: Set<Door.ClassId> = []

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      PartTitle(Labels.useElsewhere)
      Text(elsewhere.about).foregroundStyle(Look.text2)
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
              Text(elsewhere.replaces).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            }
          }
        }
        .toggleStyle(.checkbox)
      }
      HStack {
        Spacer()
        Button(Labels.cancel) { model.closeElsewhere() }.keyboardShortcut(.cancelAction)
        Button(elsewhere.useIn.indices.contains(ticked.count) ? elsewhere.useIn[ticked.count] : "") {
          model.use(in: elsewhere.classes.map(\.id).filter(ticked.contains))
        }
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
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        PartTitle(Labels.printReports)
        Text(box?.about ?? "").foregroundStyle(Look.text2)
        Spacer()
      }
      .padding(Look.space4)
      Divider()
      HStack(spacing: 0) {
        pictured(box).frame(width: 380).frame(maxHeight: .infinity).background(Look.bg)
        Divider()
        if let box { settings(box) } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
      }
      Divider()
      HStack {
        Text(box?.line ?? "").foregroundStyle(Look.text2)
        Spacer()
        Button(Labels.cancel) { model.closeBox() }.keyboardShortcut(.cancelAction)
        Button(box?.print ?? Labels.print) { Task { await model.printBox(in: printPanel) } }
          .keyboardShortcut(.defaultAction)
          .disabled(box == nil || box?.isCounting == true || box?.pages == 0 || model.isPrinting)
      }
      .padding(Look.space4)
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .frame(width: 900, height: 640)
    .task { picture = await SheetPaper.open(model.desk.resources, page: "report-page") }
    .task(id: Pictured(page: page, box: box, paper: model.state?.paper, version: picture == nil ? 0 : 1)) {
      await draw()
    }
    .onChange(of: box?.who) { page = 0 }
    // Fewer pages, as Legal has: the last of them.
    .onChange(of: box?.pages) { _, now in if let now, now > 0, page >= Int(now) { page = Int(now) - 1 } }
    .sheet(
      isPresented: Binding {
        model.drafts != nil
      } set: {
        if !$0 { model.drafts = nil }
      }
    ) { if let drafts = model.drafts { DraftsQuestion(drafts: drafts, model: model) } }
    .alert(Labels.printReports, isPresented: Bindable(model).isAskingStale) {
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

  private func pictured(_ box: Rules.PrintBoxShown?) -> some View {
    let pages = Int(box?.pages ?? 0)
    return VStack(spacing: Look.space3) {
      if let picture {
        PaperShown(paper: picture)
          .frame(width: Self.tall * 816 / (model.state?.paper == .legal ? 1342 : 1054), height: Self.tall)
          .shadow(color: .black.opacity(0.2), radius: 6, y: 2)
          .accessibilityHidden(true)
      }
      HStack(spacing: Look.space3) {
        turn("chevron.left", Labels.previousPage, to: page - 1, of: pages)
        Text(pages > 0 ? "\(Labels.page) \(page + 1) of \(pages)" : "").monospacedDigit()
        turn("chevron.right", Labels.nextPage, to: page + 1, of: pages)
      }
    }
  }

  private func turn(_ icon: String, _ name: String, to: Int, of pages: Int) -> some View {
    Button(name, systemImage: icon) { page = to }.labelStyle(.iconOnly).disabled(!(0..<pages).contains(to)).help(name)
  }

  private func settings(_ box: Rules.PrintBoxShown) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space4) {
        if model.hasNotReturned {
          Text(PrintWords.notReturned).foregroundStyle(Look.danger).spoken(PrintWords.notReturned)
        }
        if !box.warnings.isEmpty { warnings(box.warnings) }
        part(Labels.whatToPrint) { LabeledContent(Labels.reportSetup) { Text(model.state?.panel.setup ?? "").bold() } }
        part(Labels.students) {
          Picker(
            Labels.whichStudents,
            selection: Binding {
              box.who
            } set: {
              model.does("setWho", $0)
            }
          ) { ForEach(box.choices, id: \.id) { Text($0.name).tag($0.id) } }
          .focused($isOnWho)
          .onAppear { isOnWho = true }
          Picker(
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
          .pickerStyle(.segmented)
        }
        part(Labels.page) {
          Picker(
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
          .pickerStyle(.segmented)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(Look.space5)
    }
  }

  private func part(_ name: String, @ViewBuilder _ rows: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      PartTitle(name, size: Look.textMd, level: .h3)
      rows()
    }
  }

  private func warnings(_ warnings: [Rules.WarningShown]) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.beforeYouPrint).bold()
      ForEach(warnings, id: \.words) { warning in
        Text(warning.words).fixedSize(horizontal: false, vertical: true)
        if !warning.fix.isEmpty, let first = warning.first {
          Button(warning.fix) {
            model.closeBox()
            write(first)
          }
          .controlSize(.small)
        }
      }
    }
    .foregroundStyle(Look.noticeText)
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.noticeBg, in: .rect(cornerRadius: Look.radiusSm))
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
          .buttonStyle(.borderedProminent)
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
