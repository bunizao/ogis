# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Next.js-based Open Graph image generation service, originally for the Attegi Ghost theme. Renders 1200x630 social preview images in eleven themes (`pixel`, `modern`, `editorial`, `swiss`, `terminal`, `gallery`, `postcard`, `bauhaus`, `blueprint`, `oil`, `minimal`). Deploys to Vercel or self-hosts from the `Dockerfile`.

## Development Commands

```bash
bun install          # Install dependencies (bun is the configured package manager)
bun run dev          # Start dev server at http://localhost:3000
bun run build        # Production build
bun run start        # Start production server
bun test             # Run full Bun test suite
bun scripts/bench-og.mjs --cold 3   # Cold/warm render latency per theme and font (after a build)
```

**Test URL**: `http://localhost:3000/api/og?title=Hello&site=Blog`

## Architecture

**Runtime**: Next.js 16, App Router, Node.js runtime (Next 16.4 deprecated the Edge Runtime), `next/og` (Satori), TypeScript strict mode.

### Key Files

- `app/api/og/handler.tsx` — Main OG handler: route-key check, text sanitization and caps, accent parsing, image prefetch, theme dispatch.
- `app/api/og/themes/` — One file per theme, each exporting `loadFonts` + `render`. `index.ts` is the registry, `shared.tsx` holds `Img`, `Cover`, `FILL`, `fitFontSize`, `brightness`, `seededRandom` and the Fontsource loader, `cjk-fonts.ts` the CJK fallback, `public-files.ts` the disk reads for bundled fonts and images, `optical.ts` a first glyph's side bearing (read from the TTF) and an inlined image's aspect ratio, for optical alignment.
- `app/api/og/route.tsx` — `/api/og` wrapper around the shared handler.
- `app/api/[ogKey]/route.tsx` — `/api/<key>` wrapper for the `OG_API_PATH` alias and the legacy `OG_SECRET` path.
- `app/api/debug/route.ts` — `OG_ENABLE_DEBUG=true` only: reports why `image`/`icon`/`avatar` were accepted or rejected.
- `app/lib/og-remote-image.ts` — Server-side image loader with SSRF checks, size/time limits and format sniffing.
- `app/lib/og-decode-image.ts` — WebP and AVIF to PNG, through the WebAssembly decoders of `@jsquash/*`. Next's tracing ships the `.wasm` files because their paths are spelled out.
- `app/lib/og-route-keys.ts` — Which `/api/<key>` segments are served. `og` is always public.
- `app/lib/og-themes.ts` — Theme keys, labels and descriptions shared by the handler and the landing page.
- `app/lib/cover-photos.ts` — Unsplash sample covers for the playground picker, with credits (also listed in the README, which the footer links to).
- `app/lib/pixel-fonts.ts` — Pixel font registry shared by the landing page and the pixel theme.
- `app/page.tsx` — Interactive landing page with live preview form and API reference. Hover styles go only on things you can click (links, buttons, tiles); table rows and decoration stay still.
- `components/og-card-skeleton.tsx` — Card-shaped placeholder for `/api/og` images while they render. Gallery tiles keep it under the image; the playground preview shows it until the first render only.
- `app/link-previews.tsx` — X, Slack and iMessage stand-ins that the playground shows the card inside.
- `components/ui/` — shadcn components (new-york, `radix-ui` package). Add more with `bunx shadcn@latest add <name>`, then point their `cn` import at `@/lib/utils`.
- `proxy.ts` — API-only mode gate (returns 404 for frontend routes when `OG_API_ONLY=true`).
- `public/favicon.svg` — The logo, also used in the header and README: the default card in miniature on a 16×16 pixel grid, so it stays crisp at 16px. `apple-touch-icon.png` is a full-bleed 180px render of it (`rsvg-convert`, radius and edge stroke removed); re-render it when the SVG changes.
- `public/default-bg.jpg` — Starfield used by `pixel`/`modern`/`gallery` when no image is given.
- `public/fonts/` — Every theme font: the pixel TTFs (Zpix, Geist Pixel variants) and one folder per Fontsource family with its licence. Sources in its README.
- `public/oil/` — Van Gogh brushwork details (The Met, CC0) and `impasto.png`, the light and shade of the Irises background, for the `oil` theme.
- `Dockerfile` — Standalone image; `.github/workflows/docker.yml` builds it on PRs and publishes it to GHCR from `main` and `v*` tags.

### Image Generation Flow

1. **GET `/api/og` or `/api/<alias>`** with `title`, `site`, `excerpt`, `author`, `date`, `reading`, `tag`, `accent`, `image`, `icon`, `avatar`, `theme`, `pixelFont`
2. **Route key** — unknown keys return 404. No signatures: they were removed because `/api/og` is public anyway; stale `sig`/`exp` params are ignored
3. **Images** — `loadRemoteImage()` fetches each URL server-side and inlines it as a data URL, so Satori never fetches user URLs itself. Rejected images become `null` and the theme lays out without them
4. **Fonts** — All read from disk: pixel fonts, and Fontsource 5.3.0 latin TTFs at `public/fonts/<id>/latin-<weight>-<style>.ttf` (Satori needs TTF/OTF, not woff2). A new cut needs its file there; the theme tests load every cut. CJK text gets Noto Sans SC/JP/KR subsets at 400 and 700 from `fonts.googleapis.cn`, which mainland China can reach; if that fails, next/og's own fallback fetches 400 from `fonts.googleapis.com`. Pixel with Zpix skips it (`coversCjk`)
5. **Text** — Typographic dashes, smart quotes and Unicode spaces normalized; fields capped by code point
6. **Render** — Satori → PNG. `app/lib/og-cache-control.ts` sets `s-maxage=86400, stale-while-revalidate=604800`; `s-maxage=31536000` (browsers still revalidate) when Attegi's `ts=` cache-buster is present; `s-maxage=300` when an image failed transiently (`fetch-failed`, `unresolvable-host`)

### Remote Image Rules (`og-remote-image.ts`)

- http(s) only, default ports, no credentials; rejects `localhost`, `.localhost`, `.local` and truncated URLs (`…`, `...`, under 20 chars)
- Hostnames resolved over DoH JSON: `dns.google`, then Cloudflare, AliDNS and DNSPod (`doh.pub`) for hosts in mainland China. Each provider gets 300ms before the next joins, failures hand over at once, first answer wins; 2s timeout, 10-minute bounded cache. Every resolved IP must be public (IPv4 and IPv6, IPv4-mapped delegated to IPv4)
- Redirects followed manually, at most 3, re-checking every hop
- Downloads go through `node:http(s)` with `publicOnlyLookup`, so the socket connects to an address that passed the check, never to a second system-DNS answer (DNS rebinding). Tests spy on `remoteImageDeps.fetch` instead of opening sockets
- 4s timeout, 6 MB cap, format sniffed from bytes: PNG/JPEG/GIF/SVG pass, WebP/AVIF become PNG in `og-decode-image.ts` (Satori can't decode them), at most 25 megapixels by their header

### Satori Gotchas

These cost real debugging time; the theme render tests in `tests/themes/` catch most of them.

- A `div` with more than one child needs `display: flex` (or `none`/`contents`). There is no inline text flow: text plus a `<span>` become flex items.
- `inset` is ignored. Use explicit `top/left/width/height` (`FILL` in `shared.tsx`). `top: 'auto'` logs a warning and `top: undefined` crashes, so omit the key entirely when anchoring to `bottom`.
- `lineClamp` needs `display: 'block'` and a single string child.
- `textWrap: 'balance'` combined with `lineClamp` ellipsizes too early. Use `textWrap: 'pretty'`.
- `<img>` needs `width`/`height` props (use `Img`/`Cover`).
- Satori only reaches for another font when no listed font has the glyph, and next/og's fallback loads weight 400 only. So when `cjk-fonts.ts` fails, bold CJK titles render regular.
- `next/og` defaults `cache-control` to revalidate on every request; the handler replaces it.

### Self-hosting Constraints

- Never fetch our own origin. Behind a proxy or a Docker port mapping the server often can't reach its public URL, so bundled fonts and images go through `readPublicFile`/`publicImage` (`public-files.ts`). Next's tracing follows that `path.join` and ships `public/` with the server build.
- Themes that draw bundled images load them in an async `render`.
- `output: 'standalone'` is only set when `NEXT_OUTPUT=standalone` (the Dockerfile does); `next start` warns about it otherwise.
- No native modules: the Dockerfile builds once on the build platform and copies the output into each target arch.

### Packages

- First look whether the platform, Next.js or something already installed does it.
- Take the newest major version. If something holds it back, say what in `.github/dependabot.yml`, beside the line that ignores it.
- Versions are exact; `bun add` writes them that way (`bunfig.toml`).
- Say in the pull request what a new package is for. When the last use of a package goes, remove the package.

### Testing

- `.github/workflows/test.yml` runs `tsc --noEmit` and `bun test` on PRs and `main`. Its fresh checkout is what catches a bundled font or image that exists locally but was never committed: the theme tests read every one from `public/`.
- Bun's `mock.module` is process-wide and outlives `mock.restore()`, so it leaks into later test files. Prefer `spyOn` on real objects (see `tests/api/og.handler.test.ts`).
- `resolveOgRouteKeys()` runs at module load; tests that change env re-import the handler with a `?case=` query.

### API-Only Mode

Set `OG_API_ONLY=true` to disable non-API frontend routes. The proxy (`proxy.ts`) returns `404` for everything outside `/api/*` and `/_next/*`.
