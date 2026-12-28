# Round 6.71.0 - death zones row

Date: 2026-12-28. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks.

## What was missing or wrong

- **The new minimap death zones could not be turned off.** Round 6.70.0 added
  dim red crosses for the recent death zones (up to 8, 5 minutes each) on the
  minimap, next to the bright cross of the last death spot. Some players want a
  clean minimap. The new `death zones` row in the play tab (`deathZones`, on by
  default, visible in simple mode) sits under the filter buttons and turns the
  dim crosses on or off. The last death spot still draws its bright cross. The
  choice is saved in `sl.ui`, carried by export/import and backup, and old
  configs keep the zones on.

## Sources

- Current slither.io game script and the Greasy Fork slither.io list.
- NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat,
  SLITHER.IO MOD MENU 143X and Slither.io Autoplay.

## Tests

- `tests/features671.test.js` (3 checks): the version and the row, the saved
  choice and sync, and the minimap skipping the death zones while the last
  death spot still draws.
- 522 unit tests in total. The build wrote the script, the meta and
  SHA256SUMS.txt at 6.71.0.
