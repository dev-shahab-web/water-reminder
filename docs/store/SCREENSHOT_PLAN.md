# Screenshot Plan

Capture screenshots from a release build or Play-installed internal build.

The current set is in `phone-play-listing-2026-12-31/`. Use the same plan when you take new captures.

| #   | Screen            | Sample data                   | Light | Caption                          |
| --- | ----------------- | ----------------------------- | ----- | -------------------------------- |
| 1   | Today             | Half of the goal, 3 drinks    | Day   | Drink water with Mochi           |
| 2   | Goal reached      | The drink that reaches it     | Day   | Every sip makes Mochi happy      |
| 3   | Home screen       | Large widget                  | Day   | Mochi on your home screen        |
| 4   | Reminders         | Reminders switched on         | Dusk  | Gentle reminders, never pressure |
| 5   | History           | A finished day                | Dusk  | Look back at any day             |
| 6   | Insights          | A streak of good days         | Dusk  | See your good days add up        |
| 7   | Today at night    | Goal reached, dark theme      | Night | The river follows your clock     |
| 8   | Settings, privacy | Anonymous diagnostics are off | Night | Private by default               |

## Capture Notes

- Use realistic but synthetic hydration data.
- Do not show Play Console, Firebase, logs, debug menus, or raw exceptions.
- Do not use claims like medically accurate, prevents dehydration, or guaranteed reminders.
- After new captures, run `node scripts/render-store-screenshots.cjs`. It adds the frame and the caption.
