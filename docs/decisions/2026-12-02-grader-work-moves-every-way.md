# Zoomed In, the Work in the Grader Moves Every Way (2026-12-02)

Colin, Dec 2 2026: "when dragging around the student assignment on the artboard of the grader, users can only drag vertically. when zoomed in, they'd like to be able to drag it horizontally, too. as if it's on a table and you're over top of it." After a reading of the quad and the design council he chose free movement without a twist: "Yes, build it".

1. Past 100% of the fit, the work has half a pane of empty room on every side (`--pan-x`, `--pan-y`, set by `GraderView`; drawn in `teacher/grader.css`). A drag, the wheel, a trackpad, two fingers and the scroll bars move it any way, one to one, and it stays where it is let go. A drag on the empty room moves it too.
2. Part of the work always stays in view: an edge comes to the middle of the pane and no further, so at least half the pane, or half a page narrower than the pane, still shows work.
3. At 100% or less there is no room and nothing changes: choosing Fit Width, Whole Page or Side by Side puts the work back in its place.
4. Each student's work opens at its home, the top of the first page, centred across the pane, wherever the last student's was left (`GraderView.putPane`). Before, a zoomed page wider than the pane opened at its left edge.
5. From the keyboard, with the pane focused: ↑ and ↓ move the work as before, and Shift with ← or → moves it sideways. ← and → alone stay Previous and Next Student.
6. No twist. Rotate stays a button, a quarter turn at a time: Mark Up keeps its marks against those quarter turns, the marking apps teachers know (GoodNotes, Notability, Preview) do not turn on a twist, and a gesture needs a one-click way to do the same thing (WCAG 2.2, 2.5.1 and 2.5.7).

What it does not change: the fits and the zoom steps, the Hand and Space, the pinch and the Ctrl-wheel zoom, the room the pages already had to come out from under the rubric when it is Over, Mark Up, or anything stored. A photo taken crooked is still crooked: straightening one would be its own piece of work.
