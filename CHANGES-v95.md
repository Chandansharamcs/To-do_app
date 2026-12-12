# v95 (5.41.0) — a fresh, cosy look (on top of v94)

## New default look ("Fresh")
- Cards: softer corners, hairline border, faint inner glow. Nav: frosted dock with a lit active tab. Header: shell prompt with a live blinking caret; card headings get a terminal caret.
- The original look is kept as the free **Classic** option for each part (shop → look).

## Shop → look (28 new things to buy, each part separate, 80-300 ◉)
- **Cards:** Paper, Glass, Stitched, Brackets, Pixel frame.
- **Nav bars:** Pebble, Statusline (tmux), LED, Ticket.
- **Headers:** Ribbon, Box banner, Status bar, Marquee.
- **Scenes (animated SVG/CSS):** Rain, Fireflies, Fireplace, Night sky, Petals, Code rain, Aurora.
- **Boot screens (typed, once per session, tap to skip):** Quick, BIOS, Tea time, Login.
- **Try before you buy:** "try" shows any item for 10 seconds without owning it.
- Every part has a free default, so nothing is ever unset; an equipped item you do not own is ignored.

## Cosy themes and sets
- New themes: Cocoa, Mossy Hollow, Cherry Dusk, Rainy Window, Fireside (all pass the contrast checks).
- **Cosy sets** (theme + all five parts, cheaper than buying them one by one, worn immediately): Cosy Cabin, Rainy Night, Sakura Garden, Hearth & Moss.

## Care taken
- All motion respects "reduce motion": scenes freeze, caret/marquee stop, boot screens are skipped.
- Scenes never block taps (`pointer-events: none`).
- Fixed in passing: a shop theme id that equals a level-theme id would silently fall back to the default; a test now guards it.

## Fixed before shipping
- **Shop → theme sets:** an owned theme always offered "use" ... except it read the
  stored theme id, which the theme engine rewrites whenever it falls back. The card
  could say "in use" for a theme that was not on, with the only button disabled.
  The browser suite now walks the whole flow: wear A, switch to B, wear A again.
- **Bundles tab** read `theme.name` off a lookup that returns null for an unknown
  theme id -- one bad bundle would have taken the whole tab down. Falls back now.
- **Shop tab strip** was 19dp wider than a 320dp screen once "cosy sets" and "look"
  were added: the page scrolled sideways. It wraps; tabs may shrink.
- **Fresh header** added a prompt caret that pushed the clock off a 320dp screen.
  The caret is hidden below 360dp; the clock never moves.
- **BIOS boot screen** printed a hard-coded `v5.40`; it now prints the running
  `APP_VERSION`, so it cannot go stale.
- **`native.test.mjs`** had its arithmetic assertion replaced by the release
  literal `5041000` (the v94 lesson in reverse: the number was right, but the test
  now passes by coincidence and breaks at every bump). The arithmetic is back,
  together with the guard that `APP_VERSION`, `BUNDLE_VERSION`, `APP_VERSION_CODE`
  and `version.json` all agree with `package.json`.
- **`cloud.spec.mjs`** was red on two counts that had nothing to do with the app:
  it read `.update-card .note-when` from two different cards, and it expected the
  AI key back from a backup made with "include AI keys" off (off is deliberate --
  a recovery code alone must never carry the key). Both now test the real promise.

## Tests
- 45 node test files (1000 checks), plus browser suites `v92.spec.mjs`,
  `v94.spec.mjs` and `v95.spec.mjs` (**9** checks: looks, try/buy, bundles, tampered
  saves, boot, scenes in both orientations, and the 320dp layout guards).

## Conditions (unchanged)
- `bundle.js` here is built with the mediabunny stub; run `npm install && npm run build` before deploying.
- Android native alarms are still untested on a device; see CHANGES-v94.md.
