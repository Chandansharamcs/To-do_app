# v97 / 5.43.0 — terminal widgets

- One Android widget, configured in Shop → widgets. The free default is a square, opaque pixel-terminal design; Amber Monitor (180 coins), Violet Arcade (220), and Monochrome (160) are purchasable and can be equipped later.
- Choose routines and quests, an IST clock, the best current individual streak, a seven-day activity calendar, or level/XP stats. The selection and design apply to all placed widgets. Existing routine and quest tick actions remain available in the routines view.
- The activity calendar marks actual routine, quest or daily completions, not an invented streak. Non-clock views use the last app snapshot and ask the user to open the app when stale. Android can defer background clock refreshes.
- Fixed a race that could leave the theme shop showing the previous theme as in use after switching.
- Includes the Quest TAGS radar / level bars view that was previously pushed to the website. Tag levels use the main level curve; multi-tag entries count in full.

## Testing and limitations

The Android debug build compiled with the Android SDK; shop purchasing, equipping, persistence, native-model delivery and 360px layout have browser coverage. Widget appearance and tick actions still need a real Android device test; a debug build is not the signed release.
