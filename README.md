<img src="public/favicon.svg" alt="" width="72" height="72">

# OGIS - OG Image Service

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-blue)](https://www.typescriptlang.org/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-black)](https://vercel.com)

Open Graph images for blogs, from a single URL. Built with Next.js 16; runs on Vercel or on your own server.

**Demo**: https://og.tuuhub.com

> **⚠️ Important**: The demo site is for **demonstration** purposes **ONLY**. Please deploy your **OWN** instance for production use.

## Features

- **Eleven themes**: `pixel`, `modern`, `editorial`, `swiss`, `terminal`, `gallery`, `postcard`, `bauhaus`, `blueprint`, `oil` and `minimal`, each modelled on something real (a magazine, a museum label, a drawing sheet, a painted canvas, a product's own pages) rather than decoration
- **Your images**: cover image, site icon and author avatar, fetched and checked server-side
- **Six pixel fonts**: Zpix plus five Geist Pixel cuts, bundled in `public/fonts`
- **Fitted titles**: font size steps down with title length, and CJK counts as wide
- **Deploy anywhere**: one click on Vercel, or a Docker image for your own server
- **CDN caching**: one day fresh, one week stale-while-revalidate, a year for URLs versioned with `ts=`

## Deploy

The endpoint is `https://<your-domain>/api/og` wherever it runs.

### Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/bunizao/ogis)

No configuration is required.

### Docker

A multi-arch image (`linux/amd64`, `linux/arm64`) is published from `main`:

```bash
docker run -d -p 3000:3000 ghcr.io/bunizao/ogis
```

With Compose:

```yaml
services:
  ogis:
    image: ghcr.io/bunizao/ogis
    ports:
      - "3000:3000"
    environment:
      OG_API_ONLY: "true"
    restart: unless-stopped
```

Or build it yourself with `docker build -t ogis .`.

### Any Node.js host

OGIS is a plain Next.js app on the Node.js runtime, so it runs wherever Node 20.9+ does:

```bash
bun install
bun run build
PORT=3000 bun run start
```

### API-only mode

If you only need the API (no landing page), set `OG_API_ONLY=true`. Every path outside `/api/*` and `/_next/*` then returns `404`.

### On your own server

- **Put a cache in front.** Responses carry `s-maxage=86400, stale-while-revalidate=604800`, or `s-maxage=31536000` (a year) when the URL has a numeric `ts=` (Attegi sets it from the post's last update). Vercel's CDN honours that on its own and starts fresh with each deployment; elsewhere, a CDN (Cloudflare, Bunny) or a caching proxy (nginx `proxy_cache`, Caddy, Varnish) does the same job, but keeps `ts=` images across upgrades, so purge it if you want a new look on old posts. Without one, every crawler hit renders the image again.
- **Outbound access.** Theme fonts ship with the app. CJK glyphs come from Google Fonts' China domain (`fonts.googleapis.cn`), falling back to `fonts.googleapis.com`, and emoji from `cdn.jsdelivr.net`. Image hosts are checked over DNS-over-HTTPS before they are downloaded: `dns.google` first, then Cloudflare, AliDNS and DNSPod, so servers in mainland China resolve them too. A server that reaches none of them renders cards without remote images.
- Bundled fonts and images are read from disk, so the server never requests its own URL. Port mappings and reverse proxies need no extra configuration.

## Themes

| Theme | Look | Uses |
|-------|------|------|
| `pixel` (default) | Bitmap type over your cover image | `image`, `pixelFont`, `icon`, `avatar`, `tag`, `accent` |
| `modern` | Headline set straight on your cover image, like a magazine cover | `image`, `icon`, `avatar`, `tag`, `accent` |
| `editorial` | A centred serif opener, like a magazine feature; with `image` it becomes a two-page spread | `image`, `icon`, `avatar`, `tag`, `accent` |
| `swiss` | Heavy grotesk headline over a ruled colophon, on a strict four-column grid | `image` (one column), `tag`, `accent` |
| `terminal` | A shell session with a tmux-style status line; `image` splits the screen and is drawn in the second pane, like `imgcat` | `image`, `tag`, `accent` |
| `gallery` | Your cover printed edge to edge on a gallery wall, with the post as its museum label | `image`, `icon`, `tag`, `accent` (the wall) |
| `postcard` | The back of a postcard: printed caption, a note in pen, your cover as the stamp | `image`, `icon`, `tag`, `accent` (the ink) |
| `bauhaus` | Flat geometric tiles generated from the title, so every post gets its own pattern | `image` (a quarter circle across four tiles), `tag`, `accent` (the lead colour) |
| `blueprint` | A drawing sheet with zone markers and a title block; `image` becomes a cyanotype detail callout | `image`, `icon`, `tag`, `accent` (the sheet) |
| `oil` | The title lettered on a close-up of Van Gogh's brushwork, picked by the title; `image` is laid under real impasto so it reads as paint on canvas | `image`, `icon`, `tag`, `accent` (the site name) |
| `minimal` | Ink on a white sheet in a pale tray, like a product's own pages: the `icon` keeps its own aspect ratio and sits on the site name's baseline, the headline and excerpt at the foot, everything aligned by its ink rather than its box; `image` takes the right column | `image`, `icon`, `tag`, `accent` (a dot on the tag) |

`pixel`, `modern` and `gallery` fall back to a bundled starfield when no `image` is given. `postcard` prints a red stamp with the site's initial instead, `oil` uses one of its brushwork details, and the others simply lay out without one.

## Parameters

| Param | Max length | Notes |
|-------|-----------|-------|
| `title` | 200 | Defaults to `Untitled` |
| `site` | 80 | Defaults to `Blog` |
| `excerpt` | 300 | Clamped to two or three lines, depending on the theme |
| `author` | 80 | |
| `date` | 40 | Free text, shown as given |
| `reading` | 40 | Reading time, e.g. `5 min read` |
| `tag` | 40 | Category or kicker |
| `accent` | | Hex colour (`#e4002b` or `e4002b`). Colours the tag, or what the theme is built around (see the table above); invalid values use the theme default |
| `theme` | | `pixel`, `modern`, `editorial`, `swiss`, `terminal`, `gallery`, `postcard`, `bauhaus`, `blueprint`, `oil` or `minimal`; anything else uses `pixel` |
| `pixelFont` | | `zpix`, `geist-square`, `geist-circle`, `geist-line`, `geist-triangle`, `geist-grid` |
| `image` | | Cover image URL |
| `icon` | | Site icon URL |
| `avatar` | | Author avatar URL |

Typographic quotes, dashes and odd Unicode spaces are normalized before rendering.

Example:

```
https://your-domain.com/api/og?title=Hello&site=Blog&theme=editorial&tag=Essay&author=Jane
```

### Images

`image`, `icon` and `avatar` are downloaded by the server, never by the renderer directly:

- `http`/`https` only, on the default port, with no credentials in the URL
- The host must resolve to a public IP address, and the download connects to one of the addresses that were checked, so DNS rebinding can't point it elsewhere. This is checked again on every redirect, with at most 3 redirects
- 4 second timeout, 6 MB limit
- PNG, JPEG, GIF, SVG, WebP or AVIF, detected from the bytes rather than the extension. WebP and AVIF are decoded on the server, up to 25 megapixels; animated ones are not supported

An image that fails any check is dropped and the card renders without it. Set `OG_ENABLE_DEBUG=true` and call `/api/debug` with the same query to see why an image was rejected.

Unsplash URLs pasted without encoding (`?image=https://images.unsplash.com/photo-1?w=1600&q=80`) are reassembled automatically.

---
<details>
<summary>Developer Docs (Advanced)</summary>

## Local Development

```bash
bun install
bun run dev      # http://localhost:3000
bun run build
bun test
```

Try `http://localhost:3000/api/og?title=Hello&site=Blog`.

## Environment Variables

| Variable | Purpose |
|----------|---------|
| `OG_API_ONLY` | `true` disables non-API frontend routes |
| `OG_API_PATH` | Also serve the endpoint at `/api/<OG_API_PATH>` (one segment: letters, digits, `_`, `-`) |
| `OG_SECRET` | Legacy only. Older versions derived an `/api/og_xxxxxxxxxxxx` path from it; setting it keeps that path working |
| `OG_ENABLE_DEBUG` | `true` enables `/api/debug` |

`/api/og` is always available. Earlier versions supported HMAC-signed URLs (`sig`, `exp`). They have been removed because the public `/api/og` endpoint made signing pointless. Old signed URLs still render, and the extra parameters are ignored.

## Integration Guide

### Ghost (with Attegi Theme)

If you're using the [Attegi theme](https://github.com/bunizao/attegi) for Ghost, OG image generation is built-in. Simply configure your OG service URL in the theme settings.

### Next.js

For App Router pages (supports dynamic params), use `generateMetadata`:

```tsx
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const params = new URLSearchParams({ title: 'Hello World', site: 'My Blog', theme: 'swiss' });
  const ogUrl = `https://your-domain.com/api/og?${params}`;

  return {
    openGraph: {
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
  };
}
```

### Astro

Add to your page frontmatter or layout:

```astro
---
const params = new URLSearchParams({ title, site: siteName });
const ogImage = `https://your-domain.com/api/og?${params}`;
---

<meta property="og:image" content={ogImage} />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
```

### Hugo

Add to your template:

```html
{{ $ogImage := printf "https://your-domain.com/api/og?title=%s&site=%s" (urlquery .Title) (urlquery .Site.Title) }}

<meta property="og:image" content="{{ $ogImage }}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
```

### Other Frameworks

For other frameworks and platforms, set `og:image` meta tags to the generated URL (see the [Open Graph protocol](https://ogp.me/)).

## Customization

- **Default background**: replace `public/default-bg.jpg` with your own 1200×630 image.
- **Pixel fonts**: edit `app/lib/pixel-fonts.ts` and put the TTF files under `public/fonts`.
- **Theme fonts**: put the Fontsource TTF at `public/fonts/<id>/latin-<weight>-<style>.ttf` and load it with `loadFontsourceFamily`.
- **Themes**: each theme is one file in `app/api/og/themes/` that exports `loadFonts` and `render`. Register new ones in `themes/index.ts` and `app/lib/og-themes.ts`.

</details>

## License

MIT

## Credits

- Default background: [Cluster of Stars](https://unsplash.com/photos/cluster-of-stars-in-the-sky-qVotvbsuM_c) by [Paul Lichtblau](https://unsplash.com/@paullichtblau) on Unsplash
- Playground sample covers, all on Unsplash: [Carina Nebula](https://unsplash.com/photos/nebula--hI5dX2ObAs) and [Earth at night](https://unsplash.com/photos/photo-of-outer-space-Q1p7bh3SHj8) by NASA, [Launch at dusk](https://unsplash.com/photos/rocket-launch-light-trail-at-dusk--p-KCm6xB9I) by SpaceX, [Snow mountain under stars](https://unsplash.com/photos/snow-mountain-under-stars-phIFdC6lA4E) by Benjamin Voros, [Desert at night](https://unsplash.com/photos/desert-at-night-dSeQCOh_q7o) by Akhil Lincoln
- Oil theme brushwork (`public/oil`): details of paintings by Vincent van Gogh in [The Met's open-access collection](https://www.metmuseum.org/hubs/open-access), public domain (CC0): [Irises](https://www.metmuseum.org/art/collection/search/436528) (also the source of `impasto.png`), [Oleanders](https://www.metmuseum.org/art/collection/search/436530), [Olive Trees](https://www.metmuseum.org/art/collection/search/437998), [Women Picking Olives](https://www.metmuseum.org/art/collection/search/436536), [Roses](https://www.metmuseum.org/art/collection/search/436534) and [Wheat Field with Cypresses](https://www.metmuseum.org/art/collection/search/436535)
- Zpix pixel font by [SolidZORO](https://github.com/SolidZORO/zpix-pixel-font)
- Geist Pixel by [Vercel](https://vercel.com/font)
- Geist, Geist Mono, Inter Tight, Instrument Serif, Instrument Sans, Hanken Grotesk, Libre Caslon Text, Nanum Pen Script, Jost, B612 and Young Serif via [Fontsource](https://fontsource.org), under the SIL Open Font License
- Noto Sans SC, JP and KR via [Google Fonts](https://fonts.google.com/noto) for CJK text
