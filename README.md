# AI Design Feeds

[aiDesignFeeds.com](https://aidesignfeeds.com)

Curated RSS feed aggregator for articles at the intersection of **AI, Design, and Innovation**.

## How it works

At build time, the site fetches and parses **20+ RSS feeds** from sources spanning design/UX, AI/tech, product design systems, and innovation. Articles are deduplicated, enriched with OG images, and presented in a magazine-style layout with a hero feature, trending sidebar, and paginated story list.

The site is rebuilt daily via a scheduled Cloudflare Worker, keeping the feed fresh.

## Tech Stack

- **Astro 5** — static site framework
- **Tailwind CSS 3** — utility-first styling with a dark-mode design token system
- **rss-parser** — RSS/Atom feed parsing
- **Cloudflare Pages** — static hosting
- **Cloudflare Workers** — scheduled daily redeploy

## Features

- Aggregates 20+ feeds across design, AI, and innovation
- OG image crawling per article
- Deduplication and read-time estimation
- Hero/editor's pick and trending sidebar
- Dark mode support
- Responsive magazine-style layout
- Client-side "Load More" pagination
- RSS feed for the blog section
- Daily auto-redeploy via cron worker

## 🚀 Project Structure

```
src/
├── pages/
│   ├── index.astro       # Main RSS aggregator (the feed)
│   ├── about.astro       # About page
│   └── blog/             # Blog section
├── components/           # UI components (Header, Footer, etc.)
├── styles/
│   ├── global.css        # Tailwind directives
│   └── theme.css         # Design tokens & CSS custom properties
├── content/blog/         # Blog posts
scheduler/
│   └── worker.js         # Cloudflare Worker for daily redeploy
```

## Commands

| Command                | Action                                  |
| :--------------------- | :-------------------------------------- |
| `npm install`          | Install dependencies                    |
| `npm run dev`          | Start local dev server at `localhost:4321` |
| `npm run build`        | Build production site to `./dist/`      |
| `npm run preview`      | Preview build locally                   |

## Customization

- **Feeds**: Edit the `FEEDS` array in `src/pages/index.astro`
- **Trending rules**: Owner's posts are pinned to #1 — adjust in `index.astro`
- **Load More increment**: Change `10` in the inline script in `index.astro`
- **Colors**: Modify CSS variables in `src/styles/theme.css`
