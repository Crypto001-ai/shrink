# SHRINK — Portal-ready files in seconds

**Live demo:** https://shrink.techabdullahi.tech

SHRINK compresses passport photos and images to the exact KB limit a portal demands — Nigerian Post-UTME (commonly 20KB / 50KB / 100KB JPEG), NYSC, civil service and job applications — entirely in the browser. No uploads, no sign-up, no ads, no tracking, no watermarks. After the first visit it works offline.

## Why this exists

Every admission season, Nigerian students fight the same error: *"File size must not exceed 50KB."* Existing free compressors already do in-browser target-KB compression, so SHRINK does not pretend that alone is new. It wins on the things that decide whether a student on a phone with costly data actually finishes:

- **Fastest one-screen flow** — portal preset → add photo → download. Compression starts automatically; there is no "compress" button to hunt for.
- **Nigerian portal presets front and centre** — Post-UTME 20/50/100KB, NYSC 50KB, job application 100KB, plus custom KB.
- **Safe-under-the-limit guarantee** — portals disagree on whether 1KB is 1000 or 1024 bytes, so SHRINK treats the limit as KB × 1000 bytes and lands just under it, using nearly the full budget for maximum quality.
- **Very light page** — zero runtime dependencies, system fonts, hand-written ZIP writer. Built for Nigerian data costs.
- **Offline PWA** — installable, works without data after first load.
- **Private by architecture** — no server, no analytics, no external requests after load. Re-encoding also strips EXIF/GPS location data.
- **Batch** — shrink many photos at once, download individually or as one ZIP.
- **Honest guidance** — FAQ explains portal rules accurately, including that JAMB photo capture is biometric at accredited centres and generally not an upload.

## Features

- Drag & drop or tap to select; JPG, PNG, WebP (HEIC attempted, with an honest error if the browser cannot decode it)
- Targets: 20KB, 50KB, 100KB, 200KB, 500KB, 1MB, or custom KB
- Compression engine: binary-search JPEG quality, then dimension scaling, aiming safely under the cap at the highest possible quality; never returns a file over the limit
- Optional passport crop (300×300 centre crop) and exact width/height, collapsed under Advanced
- Before/after sizes, percentage saved, previews, per-file download, ZIP download, remove/retry, clear errors
- Accessible, mobile-first, reduced-motion aware; SEO meta, Open Graph, FAQ, WhatsApp share

## Tech

Vite + vanilla JavaScript. No runtime dependencies. Canvas API for compression, a minimal STORE-method ZIP writer for batch download, service worker + web app manifest for offline/install.

```bash
npm install
npm run dev     # local development
npm run build   # production build to dist/
npm run preview # preview the production build
```

Deploy the `dist/` folder to any static host (Vercel, Netlify, Render).

## Roadmap

- PDF shrinking (rasterize + recompress, without bloating the bundle)
- Signature resize presets
- Plain-background helper for passport photos
- More portal presets as rules are verified (always check the official portal)

## Honest limits

- PDF support is not in v1; the UI says so plainly.
- HEIC depends on the phone/browser decoder.
- Portal rules change — SHRINK helps you hit a size, but the official portal notice is the final word on format and dimensions.

## License

MIT
