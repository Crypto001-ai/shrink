# SHRINK - Get everything a portal asks for accepted on the first try

**Live demo:** https://shrink.techabdullahi.tech

SHRINK helps Nigerians prepare every file a portal asks for - passport photo, signature, documents - so uploads are accepted on the first try. Everything runs in the browser: no uploads, no sign-up, no ads, no tracking, no watermarks. After the first visit it works offline, and the whole page is light enough for cheap Android phones and costly data.

## Tools (v1.1)

One screen, three tabs:

1. **Shrink** - compress passport photos and images to an exact KB limit. Portal presets plus 15/20/50/100/200/500KB, 1MB or custom KB. Batch support with ZIP download.
2. **Check my file** - "Why was my file rejected?" Drop the rejected file, pick the rule, and SHRINK reads its real format (from file signature, not the name), size and dimensions, reports pass/fail per rule in plain language, and fixes it in one tap. Things it cannot judge (face visible, glasses, background) are a clearly labelled visual checklist for the user - never claimed as auto-checked.
3. **Signature** - photograph a signature on paper; SHRINK auto-crops to the ink, removes paper shadows (Otsu threshold, light canvas maths, no ML), and outputs a white-background JPG or transparent PNG at your KB target (default 20KB).

## Official limits only

Presets use limits confirmed from official portal pages, with source and date shown in the UI. Examples are labelled as examples.

| Rule | Limit | Source |
| --- | --- | --- |
| NYSC passport photo | 2×2 inches, white/off-white background, whole face visible, save **under 15KB** | Official NYSC portal, portal.nysc.org.ng/nysc/pre-Registration, checked 18 Dec 2026 |
| Post-UTME passport (example) | JPEG, not more than 50KB at AFUED; other universities ask 100KB | AFUED official Post-UTME notice; there is no single Post-UTME limit - each university sets its own |
| JAMB UTME | No photo upload - photograph and fingerprints are captured biometrically at accredited CBT centres | JAMB official bulletins, jamb.gov.ng |

Not confirmed, therefore not presets: WAEC/NECO photo KB limits, generic civil-service/job portal limits, NYSC document limits beyond the photo. Portal rules change; the official portal notice is always the final word.

## Why this exists

Every admission season, Nigerian students fight the same errors: *"File size must not exceed 50KB"*, wrong format, wrong dimensions, grey signature backgrounds. Existing free compressors already do in-browser target-KB compression, so SHRINK does not pretend that alone is new. It wins on finish-rate for a student on a phone with costly data:

- **One-screen flow** - pick preset → add photo → download. No "compress" button, no sign-up, no ads.
- **Safe-under-the-limit guarantee** - portals disagree on whether 1KB is 1000 or 1024 bytes, so SHRINK treats the limit as KB × 1000 bytes and lands just under it, using nearly the full budget for maximum quality.
- **Very light page** - zero runtime dependencies, system fonts, hand-written ZIP writer.
- **Offline PWA** - installable, works without data after first load.
- **Private by architecture** - no server, no analytics, no external requests after load. Re-encoding strips EXIF/GPS location data.
- **Honest guidance** - official sources with dates, examples labelled, and clear statements of what cannot be auto-checked.

## Tech

Vite + vanilla JavaScript. No runtime dependencies. Canvas API for compression and signature cleanup, a minimal STORE-method ZIP writer for batch download, service worker + web app manifest for offline/install.

```bash
npm install
npm run dev     # local development
npm run build   # production build to dist/
npm run preview # preview the production build
```

Deploy the `dist/` folder to any static host (Vercel, Netlify, Render).

## Roadmap

- **v1.2 Portal packs** - pick the portal, see a checklist of every file it needs, each slot with its confirmed size/format rule and source date.
- **v1.3 Images to one PDF** - combine document photos into a single portal-ready PDF.
- **v1.4 PDF shrinker** - lazy-loaded only when a PDF is chosen, with a page cap, so the main page stays light on cheap phones.
- **Later** - passport background replacement as an optional lazy download (AI segmentation is too heavy for the default page).

## Honest limits

- PDF shrinking is not in v1.1; the checker and UI say so plainly.
- The rejection checker verifies format, size and dimensions only. It cannot judge faces, glasses or backgrounds.
- HEIC depends on the phone/browser decoder.
- Signature cleanup works best with dark ink on plain paper in good light.

## License

MIT
