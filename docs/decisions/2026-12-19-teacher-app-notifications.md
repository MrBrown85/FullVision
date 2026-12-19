# The Teacher App Has Notifications, the App Icon Count and Widgets (2026-12-19)

The Swift teacher app gets the three Apple features the plan had left open (`docs/plans/swift-teacher-app-plan.md`, Notifications, the App Icon Count and Widgets):

1. The App Icon Count: To Grade on the app's icon, set on the phone and, with the app closed, by `badge-push` through Apple's push service.
2. Widgets: To Grade (Home and Lock Screen), Not Observed This Week, and Groups Asking.
3. Notifications: Work Handed In, Revision Sent, Short Answers to Assess, Groups Asking and A Question on Feedback, each its own switch, sent when its event happens: the app keeps no hours of its own, and the iPhone's Focus and Scheduled Summary decide when it shows (Colin: "there shouldn't be 'hours' on the app"). A push carries only an id and a kind; the phone asks the server in Canada for the words, so no student's name or work passes through Apple's servers.

The web page keeps the count alone (Colin, Nov 30: push is for teachers only, as a number). Colin: "incorporate notifications and icon number count and widgets."
