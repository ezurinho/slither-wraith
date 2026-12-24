# Round 6.71.0 - UI pass: simple mode, touch targets and a cleaner panel

Date: 2026-12-24. Scope: read the design skills, review every panel screen,
make Simple mode truly simple, polish the controls and keep the tests and
renders fresh. No live game was played and no real service was called by the
tests. The unit suite runs the real script in a stub DOM with fake storage and
fake page hooks. The browser suite runs the replica page in headless Chrome.

## What was wrong

- **Simple mode was not simple.** It still showed 14 rows and lines that
  belong to advanced: auto reconnect, champion continue, background play,
  keep awake, net guard and the nine telemetry lines (rate, survive, kills per
  minute, boost, loop, fps, tilt, pace, budget). Simple mode now keeps only
  start/stop, presets, full auto, loop cap, tilt guard, tilt limit, stop at
  champion, the session card, today goals, weekly recap, diagnostics, the
  footer and the theme picker. Everything else is advanced only. The 8 tests
  that pinned the old simple-mode list were updated to the new contract
  (features627, 628, 629, 635, 646, 648, 649, 660).
- **The checkbox and the slider were browser defaults.** The checkbox is now
  an 18 px box with a clear border, an accent fill and a check mark (dark on
  dark skins, white on light). The slider gets a 26 px hit area, a 4 px
  track, a 16 px thumb with a ring, a hover scale and a focus ring.
- **The footer was clipped.** `.sob-foot` used `bottom:-16px` with a negative
  margin, so the last note line sat 16 px below the scrollport. It now sticks
  at `bottom:0`.
- **Small controls were hard to hit.** The theme and mode buttons were 9-10.5
  px text with 2-3 px padding. Now: theme/mode 26 px, close 28 px, tabs 34 px,
  mini buttons 24 px, server rows 32 px, inputs 28 px, preset buttons 32 px,
  filter buttons 28 px, picker chips 30 px, primary button 42 px, ghost/armed
  32 px, rows 36 px. This follows WCAG 2.2 SC 2.5.8 (24x24 minimum) and moves
  toward the 44 px touch target from SC 2.5.5. The keys card uses two columns
  so the config tab still fits on screen at 1280x900.
- **Hover effects latched on touch screens.** The new pass wraps the hover
  feedback in `@media (hover:none)` so transforms and hover fills only apply
  where a pointer can hover.
- **The panel was 300 px wide with 10 px labels.** Now 320 px on desktop
  (mobile keeps full width), the header title is 13 px, the theme button
  shows an accent dot, the mode button shows the advanced state, sub headers
  get a 2 px rail, cards get 10 px radius and 8x10 padding, and the empty
  states are centered.

## What was left out

- Empty-state copy was not changed: the strings (`no runs yet`,
  `leaderboard — no data`, `records — no new best yet`, `last 14 days — no
  runs`, `vs last week — no earlier week yet`) are pinned by 9 test files and
  the browser e2e. They are already short and plain, so only their look
  changed (centered, muted).
- A compact density mode, a light/dark auto switch and a custom font size
  were left out: they add settings without a clear need.
- The game script was not touched. No new game global was needed for a UI
  pass.

## Sources

- Design skills read before the pass: polish, baseline-ui, critique-ui-screen,
  better-ui, better-interface, impeccable, better-layout, better-colors,
  better-typography, better-motion, better-writing, ui-ux-pro-max and
  anti-slop-ui (captain-pepe skills folder).
- WCAG 2.2 SC 2.5.8 Target Size (Minimum), 24x24 CSS px:
  https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- WCAG 2.2 SC 2.5.5 Target Size (Enhanced), 44x44 CSS px:
  https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html
- NN/g Progressive Disclosure:
  https://www.nngroup.com/articles/progressive-disclosure/
- Android settings design guidelines (progressive disclosure, Advanced only
  when at least 3 items):
  https://source.android.google.cn/docs/core/settings/settings-guidelines
- KDE HIG about simple vs advanced settings:
  https://blogs.kde.org/2016/02/08/hig-about-simple-vs-advanced-settings/
- Tetralogical foundations: target sizes:
  https://tetralogical.com/blog/2022/12/20/foundations-target-size/
- Craft CMS accessible target sizes:
  https://craftcms.com/blog/accessible-target-sizes
- Inside Accessibility touch target glossary:
  https://www.accessibility.com/glossary/touch-target
