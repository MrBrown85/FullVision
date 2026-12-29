import FullVisionKit
import SwiftUI
import TeacherKit

/// What rides with a bulletin's words, above them in the composer as a message's attachments do: the reminder's day
/// and assignment, the link, and each photo or PDF, each with an ✕.
struct BulletinAttached: View {
  @Bindable var draft: BulletinDraft
  let pieces: [Door.LinkableWork]
  let today: String
  let link: () -> Void

  private var any: Bool { draft.isReminder || draft.linkOn || !draft.keptFiles.isEmpty || !draft.files.isEmpty }

  var body: some View {
    if any {
      VStack(alignment: .leading, spacing: 6) {
        ScrollView(.horizontal) {
          HStack(spacing: 6) {
            if draft.isReminder { reminder }
            if draft.linkOn { linked }
            ForEach(draft.keptFiles) { file in
              chip(file.isPhoto ? "photo" : "doc", name(file.name, file.isPhoto, Int(file.pages))) {
                draft.removed.append(file.id)
              }
            }
            ForEach(draft.files) { file in
              chip(
                thumb: file.pages.first?.thumb, file.kind == "pdf" ? "doc" : "photo",
                name(file.title, file.kind != "pdf", file.pages.count)
              ) { draft.files.removeAll { $0.id == file.id } }
            }
          }
        }
        .scrollIndicators(.hidden)
        if draft.files.contains(where: { $0.kind != "pdf" }) {
          Text("Check photos for students’ faces before you post.").font(.caption).foregroundStyle(Color.ink2)
        }
      }
      .disabled(draft.busy)
    }
  }

  // MARK: Reminder

  /// A reminder stays pinned on students' pages: until a day, if one is set, and it can point at an assignment.
  @ViewBuilder private var reminder: some View {
    Menu {
      if draft.asksUntil { Toggle("Stays Pinned Until a Day", isOn: $draft.hasUntil) }
      Picker("Linked To", selection: $draft.piece) {
        Text("No Assignment").tag(Door.AssessmentId?.none)
        ForEach(pieces) { Text($0.title).tag(Door.AssessmentId?.some($0.id)) }
      }
      Button("Make It an Announcement", systemImage: "pin.slash") { draft.isReminder = false }
    } label: {
      let piece = pieces.first { $0.id == draft.piece }?.title
      pill(icon: "pin.fill", words: ["Reminder", piece].compactMap(\.self).joined(separator: " · "), tint: .action)
    }
    .accessibilityLabel("Reminder Choices")
    if draft.asksUntil, draft.hasUntil {
      DatePicker(
        "Last Day", selection: $draft.until, in: (BulletinDraft.day.date(from: today) ?? .now)...,
        displayedComponents: .date
      )
      .labelsHidden()
      .accessibilityLabel("Stays Pinned Until")
    }
  }

  // MARK: Link and files

  private var linked: some View {
    let url = draft.linkURL.trimmingCharacters(in: .whitespaces)
    let words = draft.linkName.isEmpty ? (url.isEmpty ? "Link" : url) : draft.linkName
    return HStack(spacing: 0) {
      Button(action: link) { pill(icon: "link", words: words, tint: .action, trailing: false) }
        .accessibilityLabel("Link: \(words)")
      remove("Remove the Link") { (draft.linkOn, draft.linkURL, draft.linkName) = (false, "", "") }
    }
    .background(Color.action.opacity(0.1), in: .capsule)
  }

  private func chip(thumb: Data? = nil, _ icon: String, _ words: String, remove gone: @escaping () -> Void) -> some View
  {
    HStack(spacing: 0) {
      if let thumb, let image = UIImage(data: thumb) {
        Image(uiImage: image).resizable().scaledToFill().frame(width: 26, height: 26)
          .clipShape(.rect(cornerRadius: 6)).padding(.leading, 4)
        Text(words).font(.footnote).foregroundStyle(Color.ink).lineLimit(1).padding(.leading, 6)
      } else {
        pill(icon: icon, words: words, tint: .ink2, trailing: false)
      }
      remove("Remove \(words)", gone)
    }
    .frame(minHeight: 34)
    .background(Color.black.opacity(0.05), in: .capsule)
  }

  private func pill(icon: String, words: String, tint: Color, trailing: Bool = true) -> some View {
    Label(words, systemImage: icon).font(.footnote.weight(.medium)).foregroundStyle(tint).lineLimit(1)
      .padding(.leading, 10).padding(.trailing, trailing ? 10 : 2).frame(minHeight: 34)
      .background(trailing ? tint.opacity(0.1) : .clear, in: .capsule)
  }

  private func remove(_ name: String, _ act: @escaping () -> Void) -> some View {
    Button(action: act) {
      Image(systemName: "xmark").font(.caption2.weight(.bold)).foregroundStyle(Color.ink2)
        .frame(width: 30, height: 34).contentShape(.rect)
    }
    .accessibilityLabel(name)
  }

  /// A photo from the library has no name of its own: its kind is said once.
  private func name(_ title: String, _ isPhoto: Bool, _ pages: Int) -> String {
    let kind = isPhoto ? "Photo" : "PDF"
    let named = title.isEmpty || title == kind ? kind : title
    return pages > 1 ? "\(named) · \(pages) Pages" : named
  }
}

/// A bulletin that was not posted, offered back above the words.
struct NotPostedOffer: View {
  let back: Rules.BulletinNotPosted
  let keep: (Rules.BulletinNotPosted) -> Void
  let drop: (Rules.BulletinNotPosted) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      let all = back.words.text.trimmingCharacters(in: .whitespacesAndNewlines)
      let words = all.count > 60 ? all.prefix(59) + "…" : all
      Text("Not posted: “\(words)”" + (back.why.isEmpty ? "" : " " + back.why))
        .font(.footnote).foregroundStyle(Color.ink)
      HStack(spacing: 16) {
        Button("Put It Back in the Box") { keep(back) }
        Button("Dismiss") { drop(back) }
      }
      .font(.footnote.weight(.semibold))
    }
    .padding(10).frame(maxWidth: .infinity, alignment: .leading)
    .background(Color.black.opacity(0.05), in: .rect(cornerRadius: 14))
  }
}

/// Add a Link: the address and an optional name, asked as Messages asks for a link's name.
struct LinkAlert: ViewModifier {
  @Bindable var draft: BulletinDraft
  @Binding var shown: Bool
  @State private var url = ""
  @State private var name = ""

  func body(content: Content) -> some View {
    content
      .onChange(of: shown) { if shown { (url, name) = (draft.linkURL, draft.linkName) } }
      .alert(draft.linkOn ? "Change the Link" : "Add a Link", isPresented: $shown) {
        TextField("https://", text: $url).keyboardType(.URL).textInputAutocapitalization(.never)
          .autocorrectionDisabled().accessibilityLabel("Link")
        TextField("Link Name (Optional)", text: $name).accessibilityLabel("Link Name")
        Button("Cancel", role: .cancel) {}
        Button(draft.linkOn ? "Save" : "Add") {
          let address = url.trimmingCharacters(in: .whitespaces)
          (draft.linkOn, draft.linkURL, draft.linkName) = (!address.isEmpty, address, name)
        }
      }
  }
}
