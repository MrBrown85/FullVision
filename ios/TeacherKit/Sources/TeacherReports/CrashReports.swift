import Foundation
import Sentry

/// Crash reports to Sentry, as the web page sends them (shared/sentry-init.js): no screenshots, no view tree, no user,
/// no IP address, no performance traces, and every word scrubbed (Scrub). Off in debug builds, as the web's is off on
/// localhost, so the simulator and the tests never send one.
public enum CrashReports {
  #if DEBUG
    static let isDebugBuild = true
  #else
    static let isDebugBuild = false
  #endif

  /// `dsn` is the Sentry project's address. An empty one, and nothing starts.
  public static func start(dsn: String, environment: String) {
    start(dsn: dsn, environment: environment, debug: isDebugBuild)
  }

  static func start(dsn: String, environment: String, debug: Bool) {
    guard !debug, !dsn.isEmpty else { return }
    SentrySDK.start { options in
      options.dsn = dsn
      options.environment = environment
      options.sendDefaultPii = false
      #if os(iOS)
        options.attachScreenshot = false
        options.attachViewHierarchy = false
      #else
        // A Mac app carries on after most exceptions unless it is told to report them.
        options.enableUncaughtNSExceptionReporting = true
      #endif
      options.tracesSampleRate = 0
      options.enableAutoBreadcrumbTracking = true
      options.enableNetworkBreadcrumbs = true
      options.beforeBreadcrumb = { crumb in scrub(crumb) }
      options.beforeSend = { event in scrub(event) }
    }
  }

  /// An error inside the web's data layer: its words only, scrubbed. Nothing while reports are off.
  public static func engineError(_ words: String) {
    SentrySDK.capture(message: Scrub.text(words))
  }

  static func scrub(_ crumb: Breadcrumb) -> Breadcrumb? {
    if crumb.category == "console" { return nil }
    crumb.message = crumb.message.map { crumb.category.hasPrefix("ui.") ? Scrub.url($0) : Scrub.text($0) }
    // A request keeps its method, path and status; a screen change its from and to. Anything else goes.
    for (key, value) in crumb.data ?? [:] {
      switch key {
      case "method", "status_code": continue
      case "url", "from", "to": crumb.setData(value: (value as? String).map(Scrub.url), key: key)
      default: crumb.setData(value: nil, key: key)
      }
    }
    return crumb
  }

  static func scrub(_ event: Event) -> Event? {
    event.user = nil
    event.extra = nil
    event.tags = nil
    event.request = nil
    event.context = event.context?.filter { ["os", "device", "app", "trace"].contains($0.key) }
    event.message = event.message.map { SentryMessage(formatted: Scrub.text($0.formatted)) }
    for exception in event.exceptions ?? [] {
      exception.value = exception.value.map(Scrub.text)
      // What the system said about it, which can repeat the exception's words.
      exception.mechanism?.desc = nil
      exception.mechanism?.data = nil
      for frame in exception.stacktrace?.frames ?? [] {
        frame.package = frame.package.map(withoutHome)
        frame.vars = nil
        frame.contextLine = nil
        frame.preContext = nil
        frame.postContext = nil
      }
    }
    for image in event.debugMeta ?? [] { image.codeFile = image.codeFile.map(withoutHome) }
    event.breadcrumbs = event.breadcrumbs?.compactMap(scrub)
    return event
  }

  /// An app run from a home folder carries the teacher's account name in its path.
  private static func withoutHome(_ path: String) -> String {
    path.replacing(/\/Users\/[^\/]+/, with: "/Users/[name]")
  }
}
