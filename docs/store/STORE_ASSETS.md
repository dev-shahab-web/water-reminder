# Store Assets

Use this checklist for final asset production. The phone and watch pictures with Mochi were captured on December 31, 2026: see `phone-play-listing-2026-12-31/README.md` and `wear-play-listing-2026-12-31/README.md`. The older `wear-play-listing-2026-10-20` folder shows the design before Mochi.

## Required Assets

| Asset              | Requirement                  | Status                                             |
| ------------------ | ---------------------------- | -------------------------------------------------- |
| Play icon          | 512 x 512 PNG                | Ready: `node scripts/render-brand-assets.cjs`      |
| Feature graphic    | 1024 x 500 PNG/JPG           | Ready: `node scripts/render-banners.cjs --banners` |
| Phone screenshots  | 6-8 portrait screenshots     | Ready: 8 captures on the river                     |
| Privacy policy URL | HTTPS hosted URL             | Manual hosting required                            |
| Terms URL          | HTTPS hosted URL recommended | Manual hosting required                            |

## Visual Rules

- Actual app UI only for screenshots.
- No development indicators, Metro UI, debug banners, or Expo launcher.
- No private notifications, emails, health data, contacts, or personal photos.
- Clean status bar.
- Balance light and dark theme.
- Include widget and Health Connect screenshots if policy review benefits.
- Diagnostics privacy screenshot is optional and useful if it shows clear consent.

## Manual Asset Review

- Verify adaptive icon on light/dark launchers.
- Verify monochrome icon on themed Android icons.
- Verify notification icon if notifications are used in screenshots.
- Verify the widget at its small size.

## Final Repository Paths

- Play icon: `assets/branding/store/play-store-icon.png`
- Feature graphic: `assets/branding/store/feature-graphic.png`
- GitHub banner: `assets/branding/github/github-banner.png`

Store-only graphics must not be referenced from runtime app configuration.
