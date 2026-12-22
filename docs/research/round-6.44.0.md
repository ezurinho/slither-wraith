# Round 6.44.0 - Panel UI pass

Date: 2026-12-22. Scope: the userscript panel, HUD, stats strip, death recap
and theme picker. No live game was played. The layout is checked in headless
Chrome on the local replica (`node tools/browser-e2e.js --shots`). The unit
suite runs the real script in a stub DOM.

## What was wrong

- **One long scroll in advanced mode.** More than 40 controls sat in one
  column. The section labels were 9-10 px. To find `boost duty` or `export csv`
  you had to scroll past everything else.
- **Text too small.** Section labels, small buttons, day labels and card
  captions were 8.5-10 px. The dim text colour (`#567264` on `#0f1512`) had a
  3.5:1 contrast ratio. Small text needs 4.5:1.
- **State was colour only.** The header dot was the only sign of live, menu or
  off. The diagnostics pills had no shape cue, only border colour.
- **Simple mode was not simple.** It still ran past a 1080 px screen. The
  sticky footer cut off the last rows.
- **Small bugs.** The closed-panel chip was a 34 px box with the word `wraith`
  in it. The close control was a clickable `span` with no label. The range
  input rules were not scoped, so they changed any slider on the game page.

## Sources

- Nielsen Norman Group, *Tabs, Used Right* (2024, reviewed 2026): tabs work
  for a few clear groups with short labels. Keep the tab count low. The first
  tab should hold the main content. Do not hide content that people must
  compare across tabs.
  https://www.nngroup.com/articles/tabs-used-right/
- Nielsen Norman Group, *Progressive Disclosure* (2006): show the common
  options first. Make the step to the extra options clear. Split the extra
  options into groups so people only open the group they need.
  https://www.nngroup.com/articles/progressive-disclosure/
- Nielsen Norman Group, *Accordions on Desktop* (2023): accordions cost one
  click per section and hide what is inside. Tabs work better for longer
  content on desktop.
  https://www.nngroup.com/articles/accordions-on-desktop/
- GameDesign.gg, *HUD Design Principles* (2026): anchor to screen edges. Group
  values that answer the same question. Give text its own contrast. Use
  tabular numbers. Keep a minimum text size on the smallest screen.
  https://gamedesign.gg/articles/hud-design-principles/
- Xbox Accessibility Guideline 102, *Contrast* (2026): 4.5:1 for normal text,
  3:1 for large text and inactive items. Never use colour alone.
  https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-102-contrast
- Vercel Web Interface Guidelines: label icon buttons. Show focus rings.
  Respect `prefers-reduced-motion`. Animate transform and opacity only. Use
  `role="status"` for async feedback. No `transition: all`.
  https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md
- A look at slither.io mod menus on GreasyFork (Autoplay Bot, Hoobs Slither
  Mod 2, Best Slither.io Mod Menu, Slither.io Enhancer): most use Orbitron,
  neon glow, glass blur and gradients. This panel keeps its flat lowercase
  look and one accent per skin.

## What changed

- **Header state tag.** The dot now sits next to a text tag (`live`, `menu`,
  `off`, `halted`). State is not colour only. The running dot gets a small
  ring pulse on transform and opacity. Reduced motion stops it, including on
  pseudo-elements.
- **Four tabs in advanced mode.** `play` (boost, hunting, loop, safety, hud
  and sound), `stats` (session, today, history, insights, weekly recap,
  records, last 14 days, lifetime, session goal), `tune` (sliders, kill,
  health, steer trace) and `config` (export, import, reset defaults). The tab
  bar sticks under the header. The command bar (start/stop, presets, assist,
  diagnostics) and the footer stay on every tab. Simple mode hides the tab bar
  and keeps the same basics as before.
- **Every control stays a direct child of the panel body.** Tabs only set
  `data-tab`. CSS hides the other groups. The old DOM contract and every unit
  test that walks `body.children` still work.
- **Sub-headers in play.** `boost`, `hunting`, `loop`, `safety` and
  `hud and sound` split the 24 toggles into small groups.
- **Bigger text and better contrast.** Base text is 12.5 px. Labels are
  10-11.5 px. Values are 13.5 px. Numbers use tabular figures. Carbon, light,
  ember, moss and tide each get a `--dim` colour at 4.5:1 or better on both
  surfaces. The light accent is now `#0b7a4c` so white text on the start
  button passes 4.5:1.
- **Diagnostics with a dot.** Each pill gets a small dot via `::before`
  (accent, amber, red or dim) plus its text.
- **Theme picker swatches.** Each skin chip shows its accent dot. The six
  chips sit in two rows of three.
- **Real controls.** Close and chip are `<button>` elements with `aria-label`.
  The saved flash is a `role="status"` live region. Focus rings are 2 px.
- **Scoped range inputs.** Slider rules now target `.sob input[type=range]`
  only. The game page is not touched.
- **Compact footer.** Key hints look like keycaps. The footer spans the panel
  width and sticks to the bottom of the body.

## Checks

- `node --test tests/*.test.js`: 204 tests. The new `tests/features644.test.js`
  covers version pins and source checks, the header state tag, tab switching
  and coverage, simple-mode basics, palette contrast math, picker swatches and
  button labels.
- `node tools/browser-e2e.js --shots`: all checks pass. New checks cover the
  four tabs (one active, other-tab nodes hidden, command bar visible), the
  header state tag, the dot pulse, picker swatches, the reduced-motion pulse
  stop and the 1440/1280/1024/390 fit checks. Renders in `docs/renders/` are
  refreshed, including `panel-stats-*`, `panel-tune-*`, `panel-config-*` and
  `panel-advanced-1366x768-light.png`.
