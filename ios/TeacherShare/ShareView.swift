import SwiftUI

/// Add Work To: the assessments that take work, by class. Picking one puts the files on it; FullVision asks whose pages
/// they are when it next opens.
struct ShareView: View {
  let sharing: Sharing
  private static let action = Color(red: 0, green: 0.4, blue: 0.8)

  var body: some View {
    NavigationStack {
      Group {
        switch sharing.step {
        case .reading: ProgressView("Getting Your Files…")
        case .nothing:
          ContentUnavailableView(
            "Nothing FullVision Can Take", systemImage: "doc.questionmark",
            description: Text("Share photos or PDFs to add them as student work."))
        case .failed:
          ContentUnavailableView(
            "That Didn’t Work", systemImage: "exclamationmark.triangle",
            description: Text("A file couldn’t be copied. Nothing was added. Try sharing again."))
        case .picking: if sharing.courses.isEmpty { noClasses } else { list }
        case .added(let title): added(title)
        }
      }
      .navigationTitle("Add Work To")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        if !sharing.isAdded {
          ToolbarItem(placement: .cancellationAction) { Button("Cancel") { sharing.cancel() } }
        }
      }
    }
    .tint(Self.action)
    .buttonBorderShape(.roundedRectangle(radius: 12))
    .preferredColorScheme(.light)
  }

  private var noClasses: some View {
    ContentUnavailableView(
      "No Classes Yet", systemImage: "tray",
      description: Text("Open FullVision and sign in. Your assessments show here."))
  }

  private var list: some View {
    List(sharing.courses) { course in
      Section(course.name) {
        ForEach(course.assessments) { assessment in
          Button {
            sharing.pick(assessment, of: course)
          } label: {
            VStack(alignment: .leading, spacing: 2) {
              Text(assessment.title).fontWeight(.semibold).foregroundStyle(Color.primary)
              Text(assessment.line).font(.subheadline).foregroundStyle(.secondary)
            }
          }
        }
      }
    }
  }

  private func added(_ title: String) -> some View {
    VStack(spacing: 16) {
      Image(systemName: "checkmark.circle.fill").font(.system(size: 56)).foregroundStyle(Self.action)
      Text("Added to " + title).font(.title2.bold()).multilineTextAlignment(.center)
      Text("Open FullVision to say whose pages they are.").multilineTextAlignment(.center).foregroundStyle(.secondary)
      Button {
        sharing.finish()
      } label: {
        Text("Done").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 28)
      }
      .buttonStyle(.borderedProminent).controlSize(.large)
    }
    .padding(24)
  }
}
