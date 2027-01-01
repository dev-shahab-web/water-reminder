# Play Store Visual Assets

## Visual Direction

Play Store assets look like the product: Mochi the otter by the river, calm and useful. The pictures come from the app's own drawing code, and screenshots are real captures.

| Asset                         | File                                               | Drawn by                                                                            |
| ----------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 512 x 512 app icon            | `assets/branding/store/play-store-icon.png`        | `node scripts/render-brand-assets.cjs`                                              |
| 1024 x 500 feature graphic    | `assets/branding/store/feature-graphic.png`        | `node scripts/render-banners.cjs --banners`                                         |
| 1080 x 1920 phone screenshots | `docs/store/phone-play-listing-2026-12-31/upload/` | `node scripts/render-store-screenshots.cjs`, from the captures in `raw/` next to it |
| 384 x 384 watch screenshots   | `docs/store/wear-play-listing-2026-12-31/upload/`  | Plain captures, no frames or captions                                               |

No medical claims, no "best app", no disease prevention, no busy lifestyle photography.

## Screenshot Set

Use 6-8 portrait screenshots:

1. Home hero with calm water progress.
2. Quick add and recent timeline.
3. Reminder controls.
4. Widget on Android launcher.
5. History.
6. Statistics.
7. Optional Health Connect explanation/connected state.
8. Settings privacy diagnostics toggle.

## Screenshot Composition

Rules:

- Real UI only.
- Use synthetic sample hydration data.
- Clean status bar.
- No personal notifications.
- No private Health Connect values.
- No raw IDs, errors, debug overlays, or development launcher.
- Capture light and dark themes in balance.
- Keep captions short and truthful.

Caption style:

- "Log water in seconds."
- "Gentle reminders, never pressure."
- "Mochi on your home screen."
- "Optional Health Connect sync."
- "Private by default."

Avoid:

- "All data stays on device."
- "Clinically accurate."
- "Prevents dehydration."
- "Guaranteed reminders."
- "Best water tracker."

## Device Frames

Device frames are optional. If used:

- Use one consistent Android device frame.
- Keep the app UI large enough to inspect.
- Do not cover important controls with captions.

## Illustration

Allowed around a screenshot: the river, the grass and Mochi as the app draws them, and the cream caption panel.

Not allowed:

- Other characters, or Mochi redrawn in another style.
- Medical diagrams.
- Fitness transformation imagery.

## Image Model Prompt For Store Graphic

> No prompt is needed: `scripts/render-banners.cjs` draws the feature graphic.
