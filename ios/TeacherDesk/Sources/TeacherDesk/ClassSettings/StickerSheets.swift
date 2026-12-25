import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// Print Sticker Sheets: whose, on what, and a picture of each as it prints
/// (features/class-settings/web/StickerSheets.tsx).
struct StickerSheets: View {
  let desk: Desk
  let classId: Door.ClassId
  @State private var given: Rules.StickerPages?
  @State private var says = ""
  /// Nil for everyone.
  @State private var picked: Set<Door.StudentId>?
  @State private var isPlain = false
  @State private var at = 0
  @State private var talk = SettingsTalk()
  /// The student whose code is new, whose sheet can be printed alone.
  @State private var renewed: Door.StudentId?
  @State private var count = ""
  @Environment(\.dismiss) private var dismiss
  @Environment(\.printPanel) private var printPanel

  var body: some View {
    let pages = given?.pages ?? []
    let going = pages.filter { picked?.contains($0.studentId) ?? true }
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.printStickers).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      if !says.isEmpty { Text(says) }
      if let given, given.refused.isEmpty {
        HStack(alignment: .top, spacing: Look.space6) {
          picture(pages)
          choices(pages)
        }
      } else {
        Text(given?.refused ?? Labels.gettingCodes)
        if given != nil { Button(Rules.ClassSettingsLabels.tryAgain) { load() } }
      }
      Spacer(minLength: 0)
      HStack {
        if given?.refused.isEmpty == true { Hint(count) }
        Spacer(minLength: 0)
        Button(Rules.ClassSettingsLabels.cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button("Print \(going.count) \(going.count == 1 ? "Page" : "Pages")") { print(going) }
          .keyboardShortcut(.defaultAction)
          .disabled(going.isEmpty)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 720, height: 660)
    .modifier(SettingsTalks(talk: talk))
    .task { load() }
    .task(id: going.count) { count = (try? await desk.door.rules.stickerSheetsSaid(Double(going.count))) ?? "" }
  }

  private func load() {
    given = nil
    Task { given = try? await desk.door.rules.askForStickerPages(classId) }
  }

  private func print(_ pages: [Rules.StickerPage]) {
    let one = pages.count == 1 ? pages.first?.fullName : nil
    let pdf = PagesPaper.pdf(pages.map { StickerSheet(page: $0, isPlain: isPlain) })
    Task { await PagesPaper.print(pdf, named: one.map { "Sticker Sheet – \($0)" } ?? "Sticker Sheets", in: printPanel) }
  }

  @ViewBuilder private func picture(_ pages: [Rules.StickerPage]) -> some View {
    if let page = pages.indices.contains(at) ? pages[at] : pages.first {
      let turned = pages.firstIndex(of: page) ?? 0
      VStack(spacing: Look.space3) {
        StickerSheet(page: page, isPlain: isPlain)
          .scaleEffect(0.5, anchor: .topLeading)
          .frame(width: 306, height: 396, alignment: .topLeading)
          .overlay { Rectangle().strokeBorder(Look.border) }
          .accessibilityElement()
          .accessibilityLabel("Sticker sheet for \(page.fullName)")
        HStack(spacing: Look.space3) {
          turn(Labels.previousSheet, "chevron.left", turned - 1, pages.count)
          Text("Sheet \(turned + 1) of \(pages.count)").font(.system(size: Look.textSm)).monospacedDigit()
          turn(Labels.nextSheet, "chevron.right", turned + 1, pages.count)
        }
        Button("New Code for \(page.firstName)") { renew(page) }
        if renewed == page.studentId {
          Button("Print \(page.firstName)’s Sheet") { print([page]) }.buttonStyle(.borderedProminent)
        }
      }
    } else {
      Text(Labels.noneToMake)
    }
  }

  private func turn(_ name: String, _ icon: String, _ to: Int, _ count: Int) -> some View {
    Button(name, systemImage: icon) { at = to }
      .labelStyle(.iconOnly).buttonStyle(.borderless).disabled(to < 0 || to >= count)
  }

  private func renew(_ page: Rules.StickerPage) {
    let rules = desk.door.rules
    Task {
      guard let asks = (try? await rules.askStickerRenewed(classId, studentId: page.studentId)) ?? nil else { return }
      await talk.ask(asks, isDanger: true) {
        guard let new = try? await rules.renewSticker(classId, studentId: page.studentId) else { return }
        says = new.says
        guard !new.text.isEmpty, let fresh = try? await rules.askForStickerPages(classId) else { return }
        (renewed, given) = (page.studentId, fresh)
      }
    }
  }

  private func choices(_ pages: [Rules.StickerPage]) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Picker(
        Labels.whichStudents,
        selection: Binding {
          picked != nil
        } set: {
          picked = $0 ? [] : nil
        }
      ) {
        Text("\(Labels.allStudents) · \(pages.count)").tag(false)
        Text(Labels.pickStudents).tag(true)
      }
      if picked != nil {
        ScrollView {
          VStack(alignment: .leading) {
            ForEach(pages, id: \.studentId) { page in
              Toggle(
                page.fullName,
                isOn: Binding {
                  picked?.contains(page.studentId) == true
                } set: {
                  if $0 { picked?.insert(page.studentId) } else { picked?.remove(page.studentId) }
                })
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .toggleStyle(.checkbox)
        .frame(maxHeight: 260)
      }
      Picker(Labels.printOn, selection: $isPlain) {
        Text(Labels.stickerSheets).tag(false)
        Text(Labels.plainPaper).tag(true)
      }
      .pickerStyle(.segmented)
      Hint(Labels.fullSize)
    }
  }
}
