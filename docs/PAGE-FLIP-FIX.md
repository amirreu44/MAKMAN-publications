# Page Flip repair

Replaced the shallow incoming-page tilt and crossfade with a hinged, two-sided sheet that turns 180 degrees. Next turns the right leaf toward the left; Previous reverses the hinge and direction. The incoming PDF remains underneath the turning sheet, with temporary shading during the turn. PDF source files and publication settings are unchanged.

Initial loading, zooming and layout-only redraws do not trigger a page turn. The first ResizeObserver notification no longer schedules a redundant redraw that can cancel the first transition. Interrupted turns release their temporary canvases; snapshots are bounded in size. Reduced-motion preferences and zero-duration settings continue to disable motion.

Validation: TypeScript and production build passed, eight service tests passed, and tests/flip.browser.mjs passed in Chromium and WebKit. Browser checks inspect the actual forward/reverse 180-degree keyframes, two page faces, correct hinge, rapid-navigation cleanup, resizing, mobile swipe, zoom and reduced motion. The test overrides only its browser response and does not edit the owner's publication records.
