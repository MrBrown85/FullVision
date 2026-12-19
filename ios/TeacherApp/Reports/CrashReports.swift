import Foundation
import Sentry

/// Crash reports to Sentry, as the web page sends them (shared/sentry-init.js): no screenshots, no view tree, no user,
/// no IP address, no performance traces, and every word scrubbed (Scrub). Off in debug builds, as the web's is off on
/// localhost, so the simulator and the tests never send one.
enum CrashReports {
  static let dsn = "https://9f39b499781faa1a39607f208edb2cb8@o4511109636685824.ingest.de.sentry.io/4511300618747984"

  static func start() {
    #if !DEBUG
      SentrySDK.start { options in
        options.dsn = dsn
        options.environment = "teacher-iphone"
        options.sendDefaultPii = false
        options.attachScreenshot = false
        options.attachViewHierarchy = false
        options.tracesSampleRate = 0
        options.enableAutoBreadcrumbTracking = true
        options.enableNetworkBreadcrumbs = true
        options.beforeBreadcrumb = { crumb in scrub(crumb) }
        options.beforeSend = { event in scrub(event) }
      }
    #endif
  }

  /// An error inside the web's data layer: its words only, scrubbed.
  static func engineError(_ words: String) {
    #if !DEBUG
      SentrySDK.capture(message: Scrub.text(words))
    #endif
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
      for frame in exception.stacktrace?.frames ?? [] {
        frame.vars = nil
        frame.contextLine = nil
        frame.preContext = nil
        frame.postContext = nil
      }
    }
    event.breadcrumbs = event.breadcrumbs?.compactMap(scrub)
    return event
  }
}
