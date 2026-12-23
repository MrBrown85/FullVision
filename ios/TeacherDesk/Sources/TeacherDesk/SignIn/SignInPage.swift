import SwiftUI
import TeacherKit

/// Signing in: a blue band with the logo's bars faint in it, and the card across its lower edge, as on the web.
struct SignInPage: View {
  let steps: SignInSteps

  var body: some View {
    GeometryReader { room in
      ScrollView {
        SignInCard(steps: steps)
          .padding(Look.space5)
          .frame(maxWidth: .infinity, minHeight: room.size.height)
      }
      .scrollBounceBehavior(.basedOnSize)
      .background(alignment: .top) { Band().frame(height: max(300, room.size.height * 0.46)).ignoresSafeArea() }
    }
    .background(Look.authBase)
    .toolbar(removing: .title)
    #if os(macOS)
      .toolbarBackgroundVisibility(.hidden, for: .windowToolbar)
    #endif
  }
}

private struct Band: View {
  var body: some View {
    LinearGradient(
      colors: [Look.authBandTop, Look.authBandBottom], startPoint: UnitPoint(x: 0.33, y: 0),
      endPoint: UnitPoint(x: 0.67, y: 1)
    )
    .overlay(alignment: .trailing) {
      Bars(strengths: [0.35, 0.5, 0.7, 1]).aspectRatio(1, contentMode: .fit).opacity(0.09).padding(.trailing, 60)
    }
    .accessibilityHidden(true)
  }
}

private struct SignInCard: View {
  let steps: SignInSteps

  var body: some View {
    VStack(spacing: 0) {
      Name()
      if steps.card == .inbox {
        Said(steps: steps)
        Inbox(steps: steps)
      } else {
        Forms(steps: steps)
      }
      Link("Privacy Policy", destination: Today.at("/privacy.html"))
        .font(.system(size: Look.textXs, weight: .medium))
        .padding(.top, Look.space3)
    }
    .padding(EdgeInsets(top: 40, leading: 36, bottom: 36, trailing: 36))
    .frame(width: 400)
    .background {
      RoundedRectangle(cornerRadius: Look.radiusXl)
        .fill(Look.surface)
        .strokeBorder(Look.authCardBorder)
        .shadow(color: .black.opacity(0.18), radius: 35, y: 30)
    }
  }
}

private struct Name: View {
  var body: some View {
    VStack(spacing: 0) {
      Bars(strengths: [0.55, 0.7, 0.85, 1])
        .background(Look.authBandBottom, in: .rect(cornerRadius: 10))
        .frame(width: 44, height: 44)
        .padding(.bottom, 14)
        .accessibilityHidden(true)
      Text("FullVision").font(.system(size: Look.text2xl, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text("The Gradebook for Communicating Student Learning in BC")
        .font(.system(size: Look.textBase))
        .foregroundStyle(Look.text2)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, Look.space1)
        .padding(.bottom, 28)
    }
  }
}

/// Sign In or Sign Up, Google, and Demo Mode.
private struct Forms: View {
  @Environment(Desk.self) private var desk
  let steps: SignInSteps

  var body: some View {
    let card = Binding {
      steps.card
    } set: {
      steps.show($0)
    }
    VStack(spacing: 0) {
      Picker("Sign in or sign up", selection: card) {
        Text("Sign In").tag(SignInSteps.Card.signIn)
        Text("Sign Up").tag(SignInSteps.Card.signUp)
      }
      .pickerStyle(.segmented)
      .buttonSizing(.flexible)
      .labelsHidden()
      .controlSize(.large)
      .padding(.bottom, 24)
      Said(steps: steps)
      GoogleButton(steps: steps)
      Rule("or use your email")
      if steps.card == .signIn { SignInForm(steps: steps) } else { SignUpForm(steps: steps) }
      Rule("or")
      Button("Try Demo Mode") { Task { await desk.startDemo() } }.buttonStyle(.wide())
      Text("Skip sign-in and explore with the Science 8 sample class. Data stays on this Mac only.")
        .font(.system(size: Look.textXs))
        .foregroundStyle(Look.text3)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, 10)
    }
    .disabled(steps.isBusy)
  }
}

/// A line across the card with words in it.
private struct Rule: View {
  let words: String
  init(_ words: String) { self.words = words }

  var body: some View {
    HStack(spacing: Look.space3) {
      VStack { Divider() }
      Text(words).font(.system(size: Look.textSm)).foregroundStyle(Look.text3).fixedSize()
      VStack { Divider() }
    }
    .padding(.vertical, Look.space4)
  }
}

/// What went wrong or right. VoiceOver says it as it changes.
private struct Said: View {
  let steps: SignInSteps

  var body: some View {
    let words = steps.problem ?? steps.news
    Group {
      if let words {
        Text(words)
          .font(.system(size: Look.textSm, weight: .medium))
          .foregroundStyle(steps.problem == nil ? Look.score3Text : Look.danger)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity)
          .padding(.vertical, 10)
          .padding(.horizontal, 14)
          .background(steps.problem == nil ? Look.score3Bg : Look.priorityLight, in: .rect(cornerRadius: Look.radiusSm))
          .padding(.bottom, Look.space4)
      }
    }
    .onChange(of: words) { _, now in
      if let now { AccessibilityNotification.Announcement(now).post() }
    }
  }
}

private struct GoogleButton: View {
  let steps: SignInSteps

  var body: some View {
    Button {
      #if os(macOS)
        guard let window = NSApp.keyWindow ?? NSApp.windows.first else { return }
      #else
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard let window = scenes.compactMap(\.keyWindow).first else { return }
      #endif
      Task { await steps.continueWithGoogle { try await $0.google(from: window) } }
    } label: {
      HStack(spacing: 10) {
        GoogleMark().frame(width: 18, height: 18).accessibilityHidden(true)
        Text(steps.isAskingGoogle ? "Opening Google…" : "Continue with Google")
      }
    }
    .buttonStyle(.wide(Look.googleText, on: Look.googleBg, edge: Look.googleBorder))
    .disabled(steps.isAskingGoogle)
  }
}
