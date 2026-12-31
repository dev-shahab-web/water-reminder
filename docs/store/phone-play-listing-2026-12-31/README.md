# Phone Play Store screenshots with Mochi

Captured on December 31, 2026, on a Pixel 8 emulator (1080 × 2400) with sample drinks.

## Upload

Upload the eight JPG files from `upload/` (1080 × 1920), in their numbered order, to the phone screenshot section.

| Order | Screen            | Caption                          |
| ----- | ----------------- | -------------------------------- |
| 1     | Today             | Drink water with Mochi           |
| 2     | Goal reached      | Every sip makes Mochi happy      |
| 3     | Home screen       | Mochi on your home screen        |
| 4     | Reminders         | Gentle reminders, never pressure |
| 5     | History           | Look back at any day             |
| 6     | Insights          | See your good days add up        |
| 7     | Today at night    | The river follows your clock     |
| 8     | Settings, privacy | Private by default               |

## How they were made

- `raw/` holds the captures as the emulator saved them. Their pixels are not retouched.
- `node scripts/render-store-screenshots.cjs` puts each capture in a phone frame on Mochi's river and adds the caption. It also makes the small copies in `docs/assets/` for the website. Add a name, such as `06-insights`, to redo only that one.
- The captures come from a private preview build that had Water Reminder Plus switched on, because the home screen widget (picture 3) is a Plus feature. That build is not in this repository and was never released.
- The drinks, streaks and goals are sample data. The status bar uses Android's demo mode.

Before release, compare them once with the final release build.
