import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// Student Page: the switch, then what students can do on it, their cards, and each student
/// (features/class-settings/web/StudentPageTab.tsx).
struct StudentPageTabView: View {
  @Bindable var model: StudentPageModel
  let className: String
  @State private var room = CGSize.zero
  @Environment(\.printPanel) private var printPanel
  @Environment(\.accessibilityReduceMotion) private var isStill
  private static let list = "student-page-list"

  var body: some View {
    let isOpen = model.now?.panel != nil && model.now?.switches.isOn == true
    ScrollViewReader { scroll in
      HStack(alignment: .top, spacing: Look.space4) {
        ScrollView {
          if let now = model.now {
            VStack(spacing: Look.space4) {
              pageSwitch(now)
              if now.switches.isOn {
                on(now) {
                  withAnimation(isStill ? nil : Look.motionEase(Look.motionBase)) {
                    scroll.scrollTo(Self.list, anchor: .top)
                  }
                }
              } else if !now.students.isEmpty {
                SettingsCard(title: Labels.stickers) { StickerRow(model: model) }
              }
            }
            .padding(.bottom, Look.space5)
          }
        }
        if let panel = model.now?.panel, model.now?.switches.isOn == true {
          PagePanelView(model: model, panel: panel, print: print).frame(width: 400)
            .transition(isStill ? .opacity : .move(edge: .trailing).combined(with: .opacity))
        }
      }
      // --motion-panel in, 200 ms out (ui/SidePanel.module.css).
      .animation(
        isStill
          ? Look.easeOut(Look.motionFast) : isOpen ? Look.motionEase(Look.motionPanel) : Look.motionEaseIn(0.2),
        value: isOpen)
    }
    .onGeometryChange(for: CGSize.self, of: \.size) { room = $0 }
    .reads(model.asked) { try await model.read() }
    .task { await model.watch() }
    .onAppear { model.came() }
    .onDisappear { model.left() }
    // Turned off, here or on another device, there is no page to preview.
    .onChange(of: model.now?.switches.isOn) { if model.now?.switches.isOn == false { model.preview = nil } }
    .box(item: $model.preview) { StudentPreviewSheet(preview: $0, room: room) }
    .box(isPresented: $model.isStickering) { StickerSheets(desk: model.desk, classId: model.classId) }
    .box(isPresented: $model.isShowing) { if let held = model.held { ShowCards(faces: held.faces) } }
  }

  private func print(_ faces: [Rules.CardFaceNow]) async {
    let name = faces.count == 1 ? "Student Card – \(faces[0].name)" : "Student Cards"
    await PagesPaper.print(PagesPaper.pdf(CardFace.pages(faces)), named: "\(name) – \(className)", in: printPanel)
  }

  private func pageSwitch(_ now: Rules.StudentPageNow) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text("Student Page").fontWeight(.semibold)
          Hint(now.switches.isOn ? Labels.isOnSays : Labels.isOffSays)
        }
        Spacer(minLength: 0)
        Toggle(
          "Student Page",
          isOn: Binding {
            now.switches.isOn
          } set: { isOn in
            Task { await model.change(.page, Door.PageChange(isOn: isOn, returns: nil)) }
          }
        )
        .toggleStyle(.houseSwitch).labelsHidden().disabled(model.said[.page] == Labels.changing)
      }
      if let said = model.said[.page] { Hint(said) }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
    .modifier(Paper())
  }

  private func on(_ now: Rules.StudentPageNow, toList: @escaping () -> Void) -> some View {
    let isWide = room.width > 1000 && now.panel == nil
    let layout =
      isWide
      ? AnyLayout(HStackLayout(alignment: .top, spacing: Look.space4))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space4))
    return layout {
      VStack(spacing: Look.space4) {
        PageSwitchesCard(model: model, now: now)
        PageStudentsCard(model: model, now: now, print: print).id(Self.list)
      }
      VStack(spacing: Look.space4) {
        SettingsCard(title: Labels.studentCards) {
          Text(now.cardsSay ?? (model.hasFailed ? Labels.couldNotLoad : Labels.loadingCards)).bold()
          Hint(now.untilSays)
          Button(Labels.manageCards, action: toList)
        }
        if !now.students.isEmpty { previewCard(now) }
      }
      .frame(width: isWide ? 300 : nil)
    }
  }

  private func previewCard(_ now: Rules.StudentPageNow) -> some View {
    let chosen = model.previewed ?? now.students[0].id
    return SettingsCard(title: Labels.preview) {
      Hint(Labels.aboutPreview)
      HousePicker(
        Labels.student,
        selection: Binding {
          chosen
        } set: {
          model.previewed = $0
        }
      ) { ForEach(now.students) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      Button(Labels.openPreview) { model.openPreview(of: chosen) }.buttonStyle(.tinted)
    }
  }
}

/// The line that opens Print Sticker Sheets. Every class has it.
struct StickerRow: View {
  let model: StudentPageModel

  var body: some View {
    HStack {
      Hint(Labels.aboutStickers)
      Spacer(minLength: 0)
      Button(Labels.printStickers) { model.isStickering = true }
    }
  }
}

/// What students can do on their page (features/class-settings/web/PageSwitches.tsx).
private struct PageSwitchesCard: View {
  let model: StudentPageModel
  let now: Rules.StudentPageNow

  var body: some View {
    SettingsCard(title: "Student Page") {
      Hint(Labels.aboutSwitches)
      Divider()
      returns
      if let extras = now.switches.extras {
        Divider()
        row(Labels.sendWork, Labels.aboutSendWork, .sendWork, extras.sendWork)
        if extras.sendWork || now.switches.hasPhotos { Hint(Labels.photosStay) }
        Divider()
        row(Labels.reflectOnFeedback, Labels.aboutReflect, .reflect, extras.reflect)
        Divider()
        row(Labels.showOverall, Labels.aboutOverall, .overall, extras.overall)
        if !now.exceptions.isEmpty { Button(now.exceptions) { model.filter = .exceptions }.buttonStyle(.blueWords) }
        HStack {
          Hint(now.wouldSee)
          if let id = model.previewed ?? now.students.first?.id {
            Button(Labels.seeWhat) { model.openPreview(of: id, isLearning: true) }.buttonStyle(.blueWords)
          }
        }
      }
      Divider()
      VStack(alignment: .leading, spacing: 2) {
        Text(Labels.reflections).fontWeight(.semibold)
        Hint(Labels.aboutReflections)
      }
    }
  }

  private func row(_ name: String, _ about: String, _ extra: Door.Extra, _ isOn: Bool) -> some View {
    SettingsChoice(name: name, hint: about) {
      Toggle(
        name,
        isOn: Binding {
          isOn
        } set: {
          model.set(extra, $0)
        }
      )
      .toggleStyle(.houseSwitch).labelsHidden()
    }
  }

  @ViewBuilder private var returns: some View {
    SettingsChoice(name: Labels.returnGrades, hint: Labels.aboutReturns) {
      Segments(
        Labels.returnGrades,
        selection: Binding {
          now.switches.returns
        } set: { way in
          guard let way, way != now.switches.returns else { return }
          Task { await model.change(.returns, Door.PageChange(isOn: nil, returns: way)) }
        }
      ) {
        Text(Labels.whenReturned).tag(Door.ReturnWay?.some(.onReturn))
        Text(Labels.whenSaved).tag(Door.ReturnWay?.some(.onSave))
      }
      .labelsHidden()
      .fixedSize()
      .disabled(model.said[.returns] == Labels.changing)
    }
    if let said = model.said[.returns] { Hint(said) }
    if now.switches.returns == nil { Hint(Labels.notChosen) }
    Hint(Labels.aboutUpdated)
  }
}
