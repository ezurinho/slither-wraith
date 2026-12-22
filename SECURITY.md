# Security Policy

## Supported versions

Only the newest userscript build is supported. Tampermonkey updates it from
`@updateURL`, and the script also checks GitHub itself, verifies the SHA-256
and stages the new copy for the next load. An older copy does not receive
fixes.

## Reporting a vulnerability

Use GitHub private vulnerability reporting on this repository:

1. Open the **Security** tab.
2. Choose **Report a vulnerability**.
3. Include the script version from the footer, the browser and Tampermonkey
   version, and the smallest reproduction you have.

Do not open a public issue for a vulnerability.

## What the script touches

- It reads the page canvas, the game globals the page already exposes and its
  own `localStorage` keys (`sl.ui`, `sl.sess`, `sl.upd.at`, `sl.upd.stage`,
  `sl.upd.failed`, `sl.upd.last`).
- It installs key listeners for `F6` to `F10` and a pointerdown listener that
  only pauses takeover after a real mouse press.
- The only network reads are the public GitHub release lookup (once per six
  hours) and, when a newer release exists, the script and `SHA256SUMS.txt` from
  raw GitHub at the tag. The download must match the GitHub asset digest and
  the checksum line, and its `@version` must match the tag, or nothing is
  saved. It sends no game data and no identifiers.

A report that the script writes outside its own keys or ships a remote payload
is in scope. A report that the game changed its canvas and the autopilot lost
track is a bug, not a vulnerability.
